// Outils communs des scénarios : ouvrir un widget v2 avec le faux Grist, lire le document après coup.
const fs = require("fs"), path = require("path");
const __C = require("./chemins");
const MOCK = fs.readFileSync(path.join(__dirname, "mock.js"), "utf8");

// ouvrir(browser, "admin/index.html", doc, { opts, tableLiee, parametres: "?UUID_=…", largeur, avant })
async function ouvrir(browser, chemin, doc, o = {}) {
  const page = await browser.newPage({ viewport: { width: o.largeur || 1200, height: o.hauteur || 800 } });
  page.on("pageerror", (e) => console.log("PAGEERROR", chemin, e.message));
  page.on("console", (m) => { const t = m.text(); if (m.type() === "error" && !/Failed to fetch|ERR_FAILED|net::/.test(t)) console.log("CONSOLE", t.slice(0, 200)); });
  await page.clock.setSystemTime(new Date(o.date || "2026-11-30T10:00:00+01:00"));
  const corps = `window.__DOC__=${JSON.stringify(doc)};window.__OPTS__=${JSON.stringify(o.opts || {})};window.__TABLE_LIEE__=${JSON.stringify(o.tableLiee || null)};` + MOCK + (o.avant || "");
  await page.route("**/grist-plugin-api.js", (r) => r.fulfill({ contentType: "text/javascript", body: corps }));
  await page.route(/^https?:\/\/(?!docs\.getgrist\.com)/, (r) => r.abort());
  await page.goto("file://" + path.join(__C.racine, "v2", chemin) + (o.parametres || ""));
  await page.waitForTimeout(o.attente || 800);
  return page;
}
// Document tel que le faux Grist l'a laissé
const docDe = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__DOC__)));
const journal = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__LOG__)));
// Colonnes d'une table du document
function colonnes(doc, table) {
  const T = doc._grist_Tables, C = doc._grist_Tables_column, ref = T.id[T.tableId.indexOf(table)];
  return C.colId.filter((_, i) => C.parentId[i] === ref);
}
function colonne(doc, table, col) {
  const T = doc._grist_Tables, C = doc._grist_Tables_column, ref = T.id[T.tableId.indexOf(table)];
  const i = C.colId.findIndex((c, k) => c === col && C.parentId[k] === ref);
  return i < 0 ? null : { type: C.type[i], isFormula: C.isFormula[i], formula: C.formula[i] };
}
function lignes(doc, table) {
  const t = doc.__data[table]; if (!t) return null;
  const cols = Object.keys(t).filter((k) => k !== "id");
  return t.id.map((id, i) => Object.fromEntries([["id", id], ...cols.map((c) => [c, t[c][i]])]));
}
const texte = (page, sel) => page.$eval(sel, (e) => e.innerText.replace(/\s+\n/g, "\n").trim()).catch(() => "(absent)");
module.exports = { __C, ouvrir, docDe, journal, colonnes, colonne, lignes, texte };
// Document v17 après installation complète du socle (onglet Installation, toutes les étapes cochées)
async function installe(browser, doc) {
  const page = await ouvrir(browser, "admin/index.html", doc);
  if (!(await page.$eval("#btn-appliquer", (b) => b.disabled))) { await page.click("#btn-appliquer"); await page.waitForTimeout(1500); }
  const d = await docDe(page);
  await page.close();
  return d;
}
module.exports.installe = installe;
// Document installé, règles appliquées (copie du schéma pour les pages publiques)
async function prepare(browser, doc) {
  const d = await installe(browser, doc);
  const page = await ouvrir(browser, "admin/index.html", d);
  await page.click("nav button[data-onglet=acces]");
  await page.waitForTimeout(800);
  await page.click("#btn-appliquer-acces");
  await page.waitForTimeout(1200);
  const d2 = await docDe(page);
  await page.close();
  return d2;
}
// Vue d'un visiteur par lien : seules les lignes données restent dans les tables citées
function vueVisiteur(doc, filtres) {
  const d = JSON.parse(JSON.stringify(doc));
  for (const [table, garder] of Object.entries(filtres)) {
    const t = d.__data[table];
    const idx = t.id.map((id, i) => [id, i]).filter(([id, i]) => garder(Object.fromEntries(Object.keys(t).map((c) => [c, t[c][i]])))).map(([, i]) => i);
    for (const c of Object.keys(t)) t[c] = idx.map((i) => t[c][i]);
  }
  return d;
}
module.exports.prepare = prepare;
module.exports.vueVisiteur = vueVisiteur;
