#!/usr/bin/env python3
"""Interprète des formules Grist du socle FPGC v2, pour les essayer sans serveur Grist.

Usage : python3 formules.py document.json [sortie.json]
Lit un document au format du faux Grist (métadonnées en colonnes, __data), calcule toutes les colonnes formules
(sauf celles qui ne se calculent que dans Grist : SELF_HYPERLINK rend un lien fictif) et écrit le document avec les
valeurs calculées. Affiche une ligne par colonne en erreur. Sous-ensemble de Grist reproduit : $Colonne, rec,
Table.lookupRecords / lookupOne (égalité sur plusieurs colonnes), références vers une ligne ($Stage.Champ),
SUM, NOW(tz=…), DATEADD, UUID, SELF_HYPERLINK, getattr(rec, …), colonnes Date / DateTime:Europe/Paris en date Python.
Ce n'est pas Grist : une formule qui passe ici peut encore échouer dans Grist, mais une erreur de syntaxe, un nom de
colonne ou de table faux, une division par zéro ou une logique fausse s'y voient.
"""
import json, sys, re, uuid, datetime
from zoneinfo import ZoneInfo

PARIS = ZoneInfo("Europe/Paris")
MAINTENANT = datetime.datetime(2026, 11, 30, 10, 0, tzinfo=PARIS)


class ErreurFormule(Exception):
    pass


class Doc:
    def __init__(self, d):
        self.d = d
        T, C = d["_grist_Tables"], d["_grist_Tables_column"]
        self.tables = {}
        for i, tid in enumerate(T["id"]):
            self.tables[T["tableId"][i]] = {"ref": tid, "cols": {}}
        par_ref = {v["ref"]: k for k, v in self.tables.items()}
        for i, cid in enumerate(C["id"]):
            t = par_ref.get(C["parentId"][i])
            if t:
                self.tables[t]["cols"][C["colId"][i]] = {"type": C["type"][i], "isFormula": C["isFormula"][i], "formula": C["formula"][i]}
        self.data = d["__data"]
        # colonnes sans valeurs (formules ajoutées par le faux Grist) : une case vide par ligne
        for t, info in self.tables.items():
            data = self.data.setdefault(t, {"id": []})
            for c in info["cols"]:
                if c not in data:
                    data[c] = [None] * len(data["id"])
        self.cache = {}
        self.erreurs = {}
        self.en_cours = set()

    def valeur_brute(self, table, col, i):
        v = self.data[table][col][i]
        typ = self.tables[table]["cols"][col]["type"]
        if v is None:
            return None
        if typ.startswith("DateTime") and isinstance(v, (int, float)):
            return datetime.datetime.fromtimestamp(v, PARIS)
        if typ == "Date" and isinstance(v, (int, float)):
            return datetime.datetime.fromtimestamp(v, datetime.timezone.utc).date()
        return v

    def valeur(self, table, col, rid):
        cle = (table, col, rid)
        if cle in self.cache:
            return self.cache[cle]
        info = self.tables[table]["cols"].get(col)
        if info is None:
            raise AttributeError(f"Table {table} n'a pas de colonne {col}")
        i = self.data[table]["id"].index(rid)
        if info["isFormula"] and info["formula"]:
            if cle in self.en_cours:
                raise ErreurFormule(f"dépendance circulaire sur {table}.{col}")
            self.en_cours.add(cle)
            try:
                v = self.evaluer(table, col, rid, info["formula"])
            finally:
                self.en_cours.discard(cle)
        else:
            v = self.valeur_brute(table, col, i)
        typ = info["type"]
        if typ.startswith("Ref:") and not isinstance(v, Record):
            v = Record(self, typ[4:], v) if v else Record(self, typ[4:], 0)
        self.cache[cle] = v
        return v

    def evaluer(self, table, col, rid, formule):
        corps = re.sub(r"\$(\w+)", r"rec.\1", formule)
        lignes = corps.split("\n")
        # une formule d'une seule expression sans return est une expression
        if not any(re.match(r"\s*return\b", l) for l in lignes) and len([l for l in lignes if l.strip() and not l.strip().startswith("#")]) == 1:
            lignes = ["return " + next(l for l in lignes if l.strip() and not l.strip().startswith("#"))]
        source = "def __f(rec):\n" + "\n".join("  " + l for l in lignes)
        env = dict(ENV)
        env.update({t: TableProxy(self, t) for t in self.tables})
        try:
            exec(source, env)
            return env["__f"](Record(self, table, rid))
        except Exception as e:  # noqa
            self.erreurs[(table, col)] = f"{type(e).__name__}: {e}"
            return None

    def tout_calculer(self):
        for t, info in self.tables.items():
            for c, ci in info["cols"].items():
                if ci["isFormula"] and ci["formula"]:
                    for rid in self.data[t]["id"]:
                        v = self.valeur(t, c, rid)
                        i = self.data[t]["id"].index(rid)
                        self.data[t][c][i] = exporter(v)


def exporter(v):
    if isinstance(v, Record):
        return v.id
    if isinstance(v, datetime.datetime):
        return v.timestamp()
    if isinstance(v, datetime.date):
        return datetime.datetime(v.year, v.month, v.day, tzinfo=datetime.timezone.utc).timestamp()
    return v


class Record:
    def __init__(self, doc, table, rid):
        self._doc, self._table, self.id = doc, table, rid or 0

    def __bool__(self):
        return bool(self.id)

    def __eq__(self, autre):
        return isinstance(autre, Record) and autre._table == self._table and autre.id == self.id or (isinstance(autre, int) and autre == self.id)

    def __hash__(self):
        return hash((self._table, self.id))

    def __getattr__(self, col):
        if col.startswith("_"):
            raise AttributeError(col)
        if not self.id:
            info = self._doc.tables[self._table]["cols"].get(col)
            if info is None:
                raise AttributeError(f"Table {self._table} n'a pas de colonne {col}")
            return None
        return self._doc.valeur(self._table, col, self.id)


class RecordSet(list):
    def __getattr__(self, col):
        return [getattr(r, col) for r in self]


class TableProxy:
    def __init__(self, doc, table):
        self._doc, self._table = doc, table

    def lookupRecords(self, **crit):
        ids = self._doc.data[self._table]["id"]
        sortie = RecordSet()
        for rid in ids:
            r = Record(self._doc, self._table, rid)
            if all(_egal(getattr(r, k), v) for k, v in crit.items()):
                sortie.append(r)
        return sortie

    def lookupOne(self, **crit):
        l = self.lookupRecords(**crit)
        return l[0] if l else Record(self._doc, self._table, 0)


def _egal(a, b):
    if isinstance(a, Record):
        a = a.id
    if isinstance(b, Record):
        b = b.id
    return a == b


def NOW(tz=None):
    return MAINTENANT.astimezone(ZoneInfo(tz)) if tz else MAINTENANT


def DATEADD(d, days=0, months=0, years=0, weeks=0):
    if d is None:
        return None
    r = d + datetime.timedelta(days=days + 7 * weeks)
    if months or years:
        m = r.month - 1 + months + 12 * years
        r = r.replace(year=r.year + m // 12, month=m % 12 + 1)
    return r


def SUM(*args):
    tot = 0
    for a in args:
        for v in (a if isinstance(a, (list, tuple)) or hasattr(a, "__iter__") and not isinstance(a, str) else [a]):
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                tot += v
    return tot


def SELF_HYPERLINK(**kw):
    return "https://grist.exemple/doc?" + "&".join(f"{k}={v}" for k, v in kw.items())


ENV = {"NOW": NOW, "DATEADD": DATEADD, "SUM": SUM, "SELF_HYPERLINK": SELF_HYPERLINK, "UUID": lambda: str(uuid.uuid4()), "getattr": getattr, "round": round, "len": len, "min": min, "max": max, "int": int, "bool": bool, "sum": sum}

if __name__ == "__main__":
    doc = Doc(json.load(open(sys.argv[1])))
    doc.tout_calculer()
    for (t, c), e in sorted(doc.erreurs.items()):
        print(f"ERREUR FORMULE {t}.{c} : {e}")
    if len(sys.argv) > 2:
        json.dump(doc.d, open(sys.argv[2], "w"))
