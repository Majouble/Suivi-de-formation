// Lot 2 : onglet Accès sur le document installé. Attendu : vérifications, règles posées en un lot (sauvegarde des
// anciennes dans Config › acces), liens à échéance exigés, règles départementales, Administration réservée aux
// propriétaires ; seconde lecture conforme ; restauration à l'identique.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, installe } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

const regles = (d) => {
  const R = lignes(d, "_grist_ACLResources"), L = lignes(d, "_grist_ACLRules");
  return L.sort((a, b) => a.rulePos - b.rulePos).map((r) => { const res = R.find((x) => x.id === r.resource) || {}; return { table: res.tableId, cols: res.colIds, f: r.aclFormula, p: r.permissionsText, ua: r.userAttributes, memo: r.memo }; });
};
(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  // règles de départ : une règle v1 sur Candidats_du_stage (à remplacer)
  const doc0 = documentV17();
  doc0.__data._grist_ACLResources = { id: [1, 2, 3], tableId: ["", "*", "Candidats_du_stage"], colIds: ["", "*", "*"] };
  doc0.__data._grist_ACLRules = { id: [1, 2, 3], resource: [1, 3, 3], aclFormula: ["", "user.Access in [OWNER]", "user.Access != OWNER"], permissionsText: ["", "+CRUD", "+C-RUD"], rulePos: [1e9, 1, 2], memo: ["", "", ""], userAttributes: ["", "", ""] };
  const doc = await installe(browser, doc0);
  let page = await ouvrir(browser, "admin/index.html", doc);
  await page.click("nav button[data-onglet=acces]");
  await page.waitForTimeout(800);
  console.log("AVANT :\n" + (await texte(page, "#acces .bandeau")));
  console.log("VÉRIFICATIONS :\n" + (await texte(page, "#acces .verif")));
  await page.click("#btn-appliquer-acces");
  await page.waitForTimeout(1200);
  console.log("STATUT :", await texte(page, "#statut-acces"));
  console.log("APRÈS :", await texte(page, "#acces .bandeau"));
  const d = await docDe(page);
  const r = regles(d);
  console.log("RÈGLES :", r.filter((x) => !x.ua).length, "| ATTRIBUTS :", r.filter((x) => x.ua).map((x) => JSON.parse(x.ua).name).join(", "));
  const voir = (table, motif) => r.filter((x) => x.table === table && (!motif || x.f.includes(motif))).map((x) => `  [${x.cols === "*" ? "table" : "colonnes"}] ${x.f || "(tous les autres)"} → ${x.p}`).join("\n");
  console.log("BD_Stages2 :\n" + voir("BD_Stages2"));
  console.log("Candidats_du_stage :\n" + voir("Candidats_du_stage"));
  console.log("Planning_du_stage (départemental) :\n" + voir("Planning_du_stage", "Départemental"));
  console.log("Annuaire_FPGC :\n" + voir("Annuaire_FPGC"));
  console.log("Satisfaction_modules :\n" + voir("Satisfaction_modules"));
  console.log("Preferences_tableau_bord :\n" + voir("Preferences_tableau_bord"));
  console.log("Config :\n" + voir("Config"));
  console.log("Administration :\n" + voir("Administration"));
  console.log("Document :\n" + voir("*"));
  const pont = (t, c) => { const T = d._grist_Tables, C = d._grist_Tables_column, ref = T.id[T.tableId.indexOf(t)]; const i = C.colId.findIndex((x, k) => x === c && C.parentId[k] === ref); return i < 0 ? "absente" : `${C.type[i]} = ${C.formula[i].split("\n").pop()}`; };
  console.log("PONTS :", ["Candidats_du_stage.Academie_du_stage", "Planning_du_stage.Departement_du_stage", "Utilisateurs.Est_national", "Annuaire_FPGC.Departement_d_affectation", "Satisfaction_modules.Stage_de_l_enquete"].map((x) => `${x} : ${pont(...x.split("."))}`).join(" | "));
  const sauvegarde = JSON.parse(lignes(d, "Config").find((l) => l.Cle === "acces").Valeur);
  console.log("SAUVEGARDE :", sauvegarde.sauvegarde.rules.length, "règle(s) sauvegardée(s)");
  console.log("SCHEMA PUBLIC :", Object.keys((JSON.parse((lignes(d, "Config").find((l) => l.Cle === "schema") || { Valeur: "{}" }).Valeur).tables) || {}).join(", "));
  console.log("SCHEMA PERSONNEL :", Object.keys((JSON.parse((lignes(d, "Config").find((l) => l.Cle === "schema_personnel") || { Valeur: "{}" }).Valeur).tables) || {}).join(", "));
  await page.close();
  // relecture : conforme
  page = await ouvrir(browser, "admin/index.html", d);
  await page.click("nav button[data-onglet=acces]");
  await page.waitForTimeout(800);
  console.log("RELECTURE :", await texte(page, "#acces .bandeau"));
  // restauration
  await page.click("#btn-restaurer");
  await page.waitForTimeout(800);
  console.log("RESTAURATION :", await texte(page, "#statut-acces"));
  const d3 = await docDe(page);
  console.log("RÈGLES RESTAURÉES :", JSON.stringify(regles(d3).map((x) => [x.table, x.f, x.p])));
  await page.close();
  // réapplication : la dernière sauvegarde contient alors les règles du socle ; celles d'avant le socle restent
  // restaurables (sauvegarde d'origine jamais écrasée)
  page = await ouvrir(browser, "admin/index.html", d);
  await page.click("nav button[data-onglet=acces]");
  await page.waitForTimeout(800);
  await page.click("#btn-appliquer-acces");
  await page.waitForTimeout(1200);
  const d4 = await docDe(page);
  const acces4 = JSON.parse(lignes(d4, "Config").find((l) => l.Cle === "acces").Valeur);
  console.log("RÉAPPLICATION :", await texte(page, "#statut-acces"), "| dernière sauvegarde :", acces4.sauvegarde.rules.length, "règle(s) | sauvegarde d'origine :", acces4.sauvegarde_origine.rules.length, "règle(s)");
  console.log("BOUTON ORIGINE :", await texte(page, "#btn-restaurer-origine"));
  await page.click("#btn-restaurer-origine");
  await page.waitForTimeout(800);
  console.log("RESTAURATION D'ORIGINE :", JSON.stringify(regles(await docDe(page)).map((x) => [x.table, x.f, x.p])));
  await page.close();
  await browser.close();
})();
