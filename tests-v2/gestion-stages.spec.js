// Lot 4 : gestion des stages (widget v1 repris et découpé), sur le document installé. Chaque onglet d'un stage
// s'affiche sans erreur ; la carte « Diffusion » enregistre département, formulaire et validité ; un sous-groupe
// est rangé dans la colonne Sous_groupes du stage ; la configuration du formulaire va dans Config_recrutement.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, prepare } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  const page = await ouvrir(browser, "gestion-stages/index.html", doc, { attente: 1500 });
  console.log("EN-TÊTE :", await texte(page, "#topbarSub"));
  console.log("ACCUEIL :", (await texte(page, "#main")).split("\n").filter(Boolean).slice(0, 6).join(" | "));
  // ouvrir le stage 1 (premier élément cliquable qui porte son id)
  await page.evaluate(() => { state.route = "stage"; state.stageId = 1; state.stageTab = "preparation"; render(); });
  await page.waitForTimeout(500);
  const onglets = await page.$$eval("[data-stage-tab], [role=tab]", (e) => e.map((x) => x.getAttribute("data-stage-tab") || x.textContent.trim()));
  console.log("ONGLETS :", onglets.join(", "));
  for (const o of onglets.filter(Boolean)) {
    await page.evaluate((o) => { state.stageTab = o; render(); }, o);
    await page.waitForTimeout(250);
    const t = (await texte(page, "#main")).split("\n").filter(Boolean);
    console.log(`ONGLET ${o} :`, t.length, "lignes —", t.slice(0, 3).join(" | ").slice(0, 160));
  }
  // carte Diffusion
  await page.evaluate(() => { state.stageTab = "preparation"; render(); });
  await page.waitForTimeout(300);
  console.log("DIFFUSION présente :", !!(await page.$("#pSaveDiffusion")));
  await page.fill("#pDepartement", "Rhône");
  await page.selectOption("#pFormRec", { index: 1 });
  await page.fill("#pRecJusque", "2026-12-01");
  await page.click("#pSaveDiffusion");
  await page.waitForTimeout(600);
  let d = await docDe(page);
  const s1 = lignes(d, "BD_Stages2")[0];
  console.log("STAGE 1 :", JSON.stringify({ dep: s1.Departement_de_formation, form: s1.Formulaire_recrutement, rec: s1.Recrutement_jusqu_au }));
  // sous-groupe
  await page.evaluate(async () => { await createSousGroupe(byId("BD_Stages2", 1), "B"); });
  await page.waitForTimeout(400);
  d = await docDe(page);
  console.log("SOUS-GROUPES :", lignes(d, "BD_Stages2")[0].Sous_groupes);
  // configuration du formulaire de recrutement (écriture dans la vue Parametres_widget)
  await page.evaluate(async () => { await saveParametreWidget("formulaireConfig", JSON.stringify({ 1: { masquees: ["taille_haut"], optionnelles: ["grade"] } })); });
  await page.waitForTimeout(400);
  d = await docDe(page);
  console.log("CONFIG RECRUTEMENT STAGE 1 :", lignes(d, "BD_Stages2")[0].Config_recrutement, "| PARAMETRES_WIDGET inchangée :", lignes(d, "Parametres_widget").find((p) => p.Cle === "formulaireConfig").Valeur);
  // création d'un stage
  const avant = lignes(d, "BD_Stages2").length;
  await page.evaluate(async () => { await addRecord("BD_Stages2", { Intitule: "Nouveau stage", Academie_de_formation: 1, Statut_du_stage: "Brouillon", Colonne_inexistante: "x" }); });
  await page.waitForTimeout(300);
  d = await docDe(page);
  console.log("CRÉATION :", lignes(d, "BD_Stages2").length - avant, "stage ajouté ; colonnes ignorées :", await page.evaluate(() => [...DocFPGC.ignorees].join(", ")));
  await page.close();
  await browser.close();
})();
