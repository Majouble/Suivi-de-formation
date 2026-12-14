/* =====================================================================
   Suivi FPGC v2 — accès au document pour les widgets repris de la v1
   ---------------------------------------------------------------------
   Les widgets de la v1 (gestion des stages, formulaire de recrutement, enquête, espace stagiaire, accueil) lisaient
   et écrivaient le document directement (grist.docApi), avec les noms de tables et de colonnes du v17 écrits en dur,
   et leurs réglages dans la table Parametres_widget. Plutôt que de réécrire leur interface, la v2 garde leur code
   d'affichage et fait passer leurs lectures et écritures par le socle :
   - DocFPGC.fetchTable(nom) : table du v17 lue par le modèle du socle (Socle.ouvrir), colonnes aux noms canoniques
     (associations de Config › roles appliquées), en colonnes comme fetchTable ;
   - DocFPGC.applyUserActions(actions) : actions écrites avec les noms du v17, traduites vers les tables et colonnes
     réelles ; une colonne absente ou calculée est ignorée (plus de « KeyError ») et notée dans DocFPGC.ignorees ;
   - « Parametres_widget » n'est plus une table : c'est une vue reconstituée depuis Config (general, pages) et les
     colonnes de chaque stage (Config_recrutement, Config_enquete). Une écriture dans cette vue est rangée au bon
     endroit : la configuration d'un stage dans la ligne du stage, un réglage commun dans Config ;
   - DocFPGC.questions(genre, stage) : questions du formulaire publié (table Formulaires), formulaire choisi pour
     le stage s'il y en a un, sinon le premier publié du genre, sinon les questions par défaut (FormulairesDefaut).
   Chargé après commun/socle.js (et commun/metier/formulaires-defaut.js). Toutes les lectures et écritures passent
   par Donnees (via le socle).
   Définit : window.DocFPGC.
   ===================================================================== */
(function () {
  "use strict";
  // clés pageId… de la v1 → clé de Config › pages (même table que l'installation)
  const PAGES_V1 = {
    pageIdFormulairePublic: "recrutement",
    pageIdEspaceStagiaire: "stagiaire",
    pageIdEnqueteSatisfaction: "enquete",
    pageIdDonneesPersonnelles: "donneesPersonnelles",
    pageIdGestionStage: "gestion",
    pageIdAnnuaireFPGC: "annuaire",
    pageIdBDStages: "stages",
    pageIdPilotageAcademique: "tableauDeBord",
    pageIdPilotageNational: "tableauDeBordNational",
    pageIdAccueil: "accueil",
  };
  const CONFIG_PAR_STAGE = { formulaireConfig: "Config_recrutement", satisfactionConfig: "Config_enquete" };

  let m = null;
  let stagesLus = [];
  let formulaires = null;
  const ignorees = new Set();

  // famille du socle d'après le nom v17 d'une table (ou son nom réel)
  function familleDe(nom) {
    for (const [famille, t] of Object.entries(Socle.TABLES)) if (t.nom === nom || (m && m.noms[famille] === nom)) return famille;
    return null;
  }
  const json = (texte, defaut) => {
    if (texte && typeof texte === "object") return texte;
    try {
      return texte ? JSON.parse(texte) : defaut;
    } catch (_) {
      return defaut;
    }
  };
  function enColonnes(lignes, colonnesConnues) {
    const cols = new Set(colonnesConnues || []);
    for (const l of lignes) for (const k of Object.keys(l)) if (k !== "id") cols.add(k);
    const t = { id: lignes.map((l) => l.id) };
    for (const c of cols) t[c] = lignes.map((l) => (l[c] === undefined ? null : l[c]));
    return t;
  }

  // vue « Parametres_widget » : une ligne par réglage de la v1, ids stables (ordre des clés)
  const CLES_VUE = ["formulaireConfig", "satisfactionConfig", "dechargeUrl", "baseUrlDocument", ...Object.keys(PAGES_V1)];
  function valeurParametre(cle) {
    const general = m.general,
      pages = m.reglage("pages") || {};
    if (CONFIG_PAR_STAGE[cle]) {
      const colonne = CONFIG_PAR_STAGE[cle],
        objet = {};
      for (const s of stagesLus) {
        const v = json(s[colonne], null);
        if (v) objet[s.id] = v;
      }
      return JSON.stringify(objet);
    }
    if (cle === "dechargeUrl") return general.lienDecharge || "";
    if (cle === "baseUrlDocument") return general.urlDocument || "";
    if (PAGES_V1[cle]) return pages[PAGES_V1[cle]] ? String(pages[PAGES_V1[cle]]) : "";
    return "";
  }
  function vueParametres() {
    return { id: CLES_VUE.map((_, i) => i + 1), Cle: CLES_VUE.slice(), Valeur: CLES_VUE.map(valeurParametre) };
  }

  const DocFPGC = {
    ignorees,
    // Grist refuse en bloc une table quand aucune règle ne peut en accorder la lecture à ce visiteur (lien absent,
    // expiré ou d'un autre type) : pour une page publique, cela veut dire « aucune ligne visible », pas une panne
    refuseeParLesRegles: (erreur) => /access rules/i.test((erreur && erreur.message) || String(erreur || "")),
    get modele() {
      return m;
    },
    async ouvrir() {
      m = await Socle.ouvrir();
      formulaires = null;
      return m;
    },
    familleDe,
    async fetchTable(nom) {
      if (!m) await DocFPGC.ouvrir();
      if (nom === "Parametres_widget") {
        if (!stagesLus.length) stagesLus = await m.lireSiPresente("stages").catch(() => []);
        return vueParametres();
      }
      const famille = familleDe(nom);
      if (!famille) {
        // table hors socle : lue telle quelle
        return Donnees.lire(nom);
      }
      if (!m.table(famille)) throw new Error(`la table ${m.noms[famille]} n'existe pas dans ce document`);
      const lignes = await m.lire(famille);
      if (famille === "stages") stagesLus = lignes;
      const colonnes = Object.keys((m.meta[m.table(famille)] || { colonnes: {} }).colonnes).map((c) => {
        const canon = Object.entries(m.assoc[famille] || {}).find(([, a]) => a.col === c);
        return canon ? canon[0] : c;
      });
      return enColonnes(lignes, colonnes);
    },
    // vrai si la colonne (nom canonique) existe dans la table du v17 nommée
    aColonne(nom, colonne) {
      const famille = familleDe(nom);
      return famille ? m.a(famille, colonne) : false;
    },
    async applyUserActions(actions) {
      if (!m) await DocFPGC.ouvrir();
      const traduites = [];
      for (const action of actions) {
        const [type, nom] = action;
        if (nom === "Parametres_widget") {
          traduites.push(...(await actionsParametre(action)));
          continue;
        }
        const famille = familleDe(nom);
        if (!famille) {
          traduites.push(action);
          continue;
        }
        if (type === "AddRecord") traduites.push(m.ajouter(famille, action[3]));
        else if (type === "UpdateRecord") traduites.push(m.modifier(famille, action[2], action[3]));
        else if (type === "RemoveRecord") traduites.push(m.supprimer(famille, action[2]));
        else if (type === "BulkRemoveRecord") traduites.push(["BulkRemoveRecord", m.table(famille), action[2]]);
        else if (type === "BulkAddRecord" || type === "BulkUpdateRecord") {
          const ids = action[2],
            cols = action[3];
          ids.forEach((id, k) => {
            const champs = Object.fromEntries(Object.entries(cols).map(([c, v]) => [c, v[k]]));
            traduites.push(type === "BulkAddRecord" ? m.ajouter(famille, champs) : m.modifier(famille, id, champs));
          });
        } else traduites.push(action);
      }
      for (const x of m.ignorees) ignorees.add(x);
      const utiles = traduites.filter((a) => !(a[0] === "UpdateRecord" && !Object.keys(a[3] || {}).length));
      if (!utiles.length) return { retValues: [] };
      const resultat = await Donnees.ecrire(utiles);
      // réglages changés : modèle rouvert (m.general et m.reglage gardaient sinon les valeurs de l'ouverture)
      if (utiles.some((a) => a[1] === Socle.TABLE_CONFIG)) await DocFPGC.ouvrir();
      return resultat;
    },
    // Lien d'une page du document (Config › pages), avec paramètres de clé de lien
    urlPage(cle, parametres) {
      const page = (m.reglage("pages") || {})[cle],
        base = String(m.general.urlDocument || "").split(/[?#]/)[0].replace(/\/+$/, "");
      if (!page || !base) return "";
      const p = new URLSearchParams(parametres || {});
      return `${base}/p/${page}${p.toString() ? "?" + p : ""}`;
    },
    async lireFormulaires() {
      if (formulaires) return formulaires;
      formulaires = m && m.table("formulaires") ? await m.lireSiPresente("formulaires") : [];
      return formulaires;
    },
    // questions publiées pour un genre (« Recrutement » ou « Enquête ») et un stage
    async questions(genre, stage) {
      const liste = await DocFPGC.lireFormulaires();
      const colonne = genre === "Enquête" ? "Formulaire_enquete" : "Formulaire_recrutement";
      const choisi = stage && stage[colonne] ? liste.find((f) => f.id === stage[colonne] && f.Publie) : null;
      const formulaire = choisi || liste.find((f) => f.Genre === genre && f.Publie);
      const publie = formulaire ? json(formulaire.Publie, null) : null;
      if (publie && Array.isArray(publie.questions) && publie.questions.length)
        return genre === "Enquête" ? publie.questions : FormulairesDefaut.completer(publie.questions);
      return (genre === "Enquête" ? FormulairesDefaut.enquete : FormulairesDefaut.recrutement).map((q) => ({ ...q }));
    },
  };

  // Écriture dans la vue Parametres_widget → ligne du stage ou Config
  async function actionsParametre(action) {
    const [type, , id, champs] = action;
    let cle = champs && champs.Cle;
    if (!cle && type === "UpdateRecord") cle = CLES_VUE[id - 1];
    const valeur = champs ? champs.Valeur : undefined;
    if (!cle || valeur === undefined) return [];
    if (CONFIG_PAR_STAGE[cle]) {
      const objet = json(valeur, {}) || {},
        colonne = CONFIG_PAR_STAGE[cle],
        sorties = [];
      if (!stagesLus.length) stagesLus = await m.lireSiPresente("stages");
      for (const s of stagesLus) {
        const avant = json(s[colonne], null),
          apres = objet[s.id] || null;
        if (JSON.stringify(avant) === JSON.stringify(apres)) continue;
        sorties.push(m.modifier("stages", s.id, { [colonne]: apres ? JSON.stringify(apres) : null }));
        s[colonne] = apres ? JSON.stringify(apres) : null;
      }
      return sorties;
    }
    const config = await Socle.lireConfig();
    if (!config) return [];
    if (cle === "dechargeUrl" || cle === "baseUrlDocument") {
      const general = { ...Socle.general(config), [cle === "dechargeUrl" ? "lienDecharge" : "urlDocument"]: valeur };
      return [Socle.actionConfig(config, "general", general)];
    }
    if (PAGES_V1[cle]) {
      const pages = { ...((config.valeurs && config.valeurs.pages) || {}) };
      const n = parseInt(valeur, 10);
      if (n > 0) pages[PAGES_V1[cle]] = n;
      else delete pages[PAGES_V1[cle]];
      return [Socle.actionConfig(config, "pages", pages)];
    }
    return [];
  }

  window.DocFPGC = DocFPGC;
})();
