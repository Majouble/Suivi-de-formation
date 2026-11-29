// Lot 3 : onglet Formulaires. Modifier une question, en ajouter une, publier : la colonne est créée dans la table des
// réponses, la version publiée change, le schéma public suit ; un brouillon n'est pas visible des pages publiques.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, colonne, prepare } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  const page = await ouvrir(browser, "admin/index.html", doc);
  await page.click("nav button[data-onglet=formulaires]");
  await page.waitForTimeout(600);
  console.log("LISTE :\n" + (await texte(page, "#formulaires .carte")));
  await page.click("[data-ouvrir='1']");
  await page.waitForTimeout(500);
  console.log("QUESTIONS :", await page.$$eval("#table-questions tbody tr", (t) => t.length));
  // modifier le libellé de la première question, en ajouter une
  await page.fill("#table-questions tbody tr[data-i='0'] input[data-champ=libelle]", "Académie où vous exercez");
  await page.click("#btn-ajouter-q");
  await page.waitForTimeout(200);
  const n = await page.$$eval("#table-questions tbody tr", (t) => t.length);
  await page.fill(`#table-questions tbody tr[data-i='${n - 1}'] input[data-champ=libelle]`, "Avez-vous déjà suivi une formation crise ?");
  await page.selectOption(`#table-questions tbody tr[data-i='${n - 1}'] select[data-champ=type]`, "Choix");
  await page.waitForTimeout(200);
  await page.fill(`#table-questions tbody tr[data-i='${n - 1}'] input[data-champ=optionsChoix]`, "Oui;Non");
  await page.fill(`#table-questions tbody tr[data-i='${n - 1}'] input[data-champ=colonneCible]`, "Formation déjà suivie");
  await page.click("#btn-brouillon");
  await page.waitForTimeout(400);
  console.log("BROUILLON :", await texte(page, "#statut-f"));
  let d = await docDe(page);
  let f = lignes(d, "Formulaires")[0];
  console.log("PUBLIÉ (avant publication) première question :", JSON.parse(f.Publie).questions[0].libelle);
  await page.click("#btn-publier");
  await page.waitForTimeout(1500);
  console.log("PUBLICATION :", await texte(page, "#publication"));
  d = await docDe(page);
  f = lignes(d, "Formulaires")[0];
  const pub = JSON.parse(f.Publie).questions;
  console.log("PUBLIÉ :", pub[0].libelle, "|", JSON.stringify(pub[pub.length - 1]));
  console.log("COLONNE CRÉÉE :", JSON.stringify(colonne(d, "Candidats_du_stage", "Formation_deja_suivie")));
  const schema = JSON.parse(lignes(d, "Config").find((l) => l.Cle === "schema").Valeur);
  console.log("SCHÉMA PUBLIC À JOUR :", schema.tables.Candidats_du_stage.some((c) => c.colId === "Formation_deja_suivie"));
  const r = lignes(d, "_grist_ACLResources").find((x) => x.tableId === "Candidats_du_stage" && x.colIds !== "*");
  console.log("RÈGLE DES CAMARADES COUVRE LA NOUVELLE COLONNE :", !!r && r.colIds.split(",").includes("Formation_deja_suivie"));
  await page.close();
  await browser.close();
})();
