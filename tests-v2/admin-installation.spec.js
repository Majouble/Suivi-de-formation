// Lot 1 : installation du socle v2 sur une copie du document v17 (structure réelle, données fictives).
// Attendu : tables du socle créées, colonnes ajoutées, réglages repris de Parametres_widget (décharge, numéros de
// pages, configuration des formulaires recopiée dans chaque stage), échelon des comptes ; rien de la v1 supprimé ni
// renommé ; une seconde installation ne propose plus rien d'automatique.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, colonnes, colonne, lignes, texte } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = documentV17();
  const colonnesAvant = Object.fromEntries(doc._grist_Tables.tableId.map((t) => [t, colonnes(doc, t)]));
  let page = await ouvrir(browser, "admin/index.html", doc);
  console.log("VERSION :", await texte(page, "#version"));
  console.log("PLAN :\n" + (await texte(page, "#plan")));
  await page.click("#btn-appliquer");
  await page.waitForTimeout(1500);
  console.log("JOURNAL :\n" + (await texte(page, "#journal-installation")));
  console.log("STATUT :", await texte(page, "#statut-plan"));
  console.log("APRÈS :\n" + (await texte(page, "#plan")));
  const d = await docDe(page);
  // rien de la v1 n'a disparu
  const disparues = [];
  for (const [t, cols] of Object.entries(colonnesAvant)) for (const c of cols) if (!colonnes(d, t).includes(c)) disparues.push(`${t}.${c}`);
  console.log("COLONNES V1 DISPARUES :", disparues.length ? disparues.join(", ") : "aucune");
  console.log("TABLES CRÉÉES :", d._grist_Tables.tableId.filter((t) => !colonnesAvant[t]).join(", "));
  // copies de la structure (pages publiques, personnel) : tables et nombre de colonnes seulement
  const resume = (cle, v) => (/^schema/.test(cle) && v && v.tables ? { tables: Object.fromEntries(Object.entries(v.tables).map(([t, cols]) => [t, cols.length])) } : v);
  console.log("CONFIG :", JSON.stringify(lignes(d, "Config").map((l) => [l.Cle, resume(l.Cle, JSON.parse(l.Valeur))])));
  for (const [t, c] of [["BD_Stages2", "Recrutement_valide"], ["BD_Stages2", "Lien_recrutement"], ["Candidats_du_stage", "Lien_valide"], ["Candidats_du_stage", "Lien_espace"], ["Candidats_du_stage", "Auteur"], ["Utilisateurs", "Echelon"]]) {
    const col = colonne(d, t, c);
    console.log(`COLONNE ${t}.${c} :`, col ? `${col.type} ${col.isFormula ? "formule" : "donnée"}\n${col.formula}` : "absente");
  }
  console.log("STAGES (config recopiée) :", JSON.stringify(lignes(d, "BD_Stages2").map((s) => [s.id, s.Config_recrutement, s.Config_enquete])));
  console.log("UTILISATEURS :", JSON.stringify(lignes(d, "Utilisateurs").map((u) => [u.Email, u.Echelon, u.Actif])));
  console.log("PARAMETRES_WIDGET intacte :", lignes(d, "Parametres_widget").length, "lignes");
  await page.close();
  // seconde ouverture : rien d'automatique
  page = await ouvrir(browser, "admin/index.html", d);
  console.log("SECONDE INSTALLATION :\n" + (await texte(page, "#plan")));
  console.log("BOUTON APPLIQUER désactivé :", await page.$eval("#btn-appliquer", (b) => b.disabled));
  // page d'administration protégée
  await page.click("#btn-page-admin");
  await page.waitForTimeout(500);
  console.log("PAGE ADMIN :", await texte(page, "#statut-page-admin"));
  const d2 = await docDe(page);
  console.log("SECTION ADMIN :", JSON.stringify(lignes({ __data: { S: d2._grist_Views_section } }, "S").map((s) => [s.tableRef, JSON.parse(JSON.parse(s.options).customView).url, s.title])));
  await page.close();
  await browser.close();
})();
