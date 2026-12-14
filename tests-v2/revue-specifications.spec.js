// Revue du 14/12 (2.0.0-alpha.3) : liens refusés par les règles d'accès (lien expiré, candidat en attente : pages
// publiques sans erreur technique), création d'un stage avec son département (compte départemental), moyennes de
// l'enquête sans les notes laissées vides.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { __C, ouvrir, docDe, lignes, colonnes, texte, prepare, vueVisiteur } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

const CONFIG_PUBLIQUE = ["general", "pages", "roles", "schema"];
const visiteur = (tables) => `window.__VISITEUR__=true;window.__VISIBLES__=${JSON.stringify(tables)};`;
const lignesUtiles = async (page, n = 4) => (await texte(page, "body")).split("\n").filter(Boolean).slice(0, n).join(" | ");
// Formules du socle calculées par formules.py ; rend le document calculé
function calculer(doc, nom) {
  const entree = path.join(__C.sorties, `${nom}-entree.json`), sortie = path.join(__C.sorties, `${nom}-sortie.json`);
  fs.writeFileSync(entree, JSON.stringify(doc));
  const erreurs = execFileSync("python3", [path.join(__dirname, "formules.py"), entree, sortie]).toString().trim();
  return { erreurs: erreurs || "aucune", doc: JSON.parse(fs.readFileSync(sortie, "utf8")) };
}
// Valeurs d'une ligne du document (format en colonnes du faux Grist)
function poser(doc, table, id, champs) {
  const t = doc.__data[table], i = t.id.indexOf(id);
  for (const [c, v] of Object.entries(champs)) {
    if (!t[c]) t[c] = t.id.map(() => null);
    t[c][i] = v;
  }
}
// Type d'une colonne du document (métadonnées du faux Grist)
function typer(doc, table, col, type) {
  const T = doc._grist_Tables, C = doc._grist_Tables_column, ref = T.id[T.tableId.indexOf(table)];
  C.type[C.colId.findIndex((c, k) => c === col && C.parentId[k] === ref)] = type;
}

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());

  // --- formules : colonnes de dates d'un autre type que prévu (Date au lieu de Date et heure, et inversement) ---
  const autresTypes = JSON.parse(JSON.stringify(doc));
  typer(autresTypes, "BD_Stages2", "Date_de_debut_de_session", "Date");
  typer(autresTypes, "BD_Stages2", "Recrutement_jusqu_au", "DateTime:Europe/Paris");
  poser(autresTypes, "BD_Stages2", 1, { Recrutement_jusqu_au: Date.parse("2026-12-01T18:00:00+01:00") / 1000 });
  const calcule = calculer(autresTypes, "revue-specifications-dates");
  console.log("FORMULES (dates d'un autre type) — erreurs :", calcule.erreurs);
  console.log("FORMULES (dates d'un autre type) :", lignes(calcule.doc, "BD_Stages2").map((s) => `${s.Intitule} : ${s.Annee_scolaire}, recrutement ${s.Recrutement_valide ? "ouvert" : "fermé"}`).join(" | "));

  // --- installation sans référentiel des établissements : départements créés sans les indicateurs qui le lisent ---
  const sansEtablissements = documentV17();
  const tablesSans = sansEtablissements._grist_Tables;
  tablesSans.tableId[tablesSans.tableId.indexOf("Etablissements_education_nationale")] = "Ancien_referentiel";
  sansEtablissements.__data.Ancien_referentiel = sansEtablissements.__data.Etablissements_education_nationale;
  delete sansEtablissements.__data.Etablissements_education_nationale;
  let page = await ouvrir(browser, "admin/index.html", sansEtablissements);
  console.log("INSTALLATION SANS ÉTABLISSEMENTS :", (await texte(page, "#plan")).split("\n").filter((l) => /Departements/.test(l)).join(" | "));
  await page.click("#btn-appliquer");
  await page.waitForTimeout(1500);
  console.log("INSTALLATION SANS ÉTABLISSEMENTS — colonnes de Departements :", colonnes(await docDe(page), "Departements").join(", "));
  await page.close();

  // --- liens refusés par les règles d'accès : Grist refuse la table entière, la page le dit simplement ---
  // candidat en attente (Paul) : planning et émargement refusés
  let v = vueVisiteur(doc, { Candidats_du_stage: (c) => c.id === 2, BD_Stages2: (s) => s.id === 1, Config: (c) => CONFIG_PUBLIQUE.includes(c.Cle) });
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: visiteur(["Candidats_du_stage", "BD_Stages2", "Config", "Reference"]), attente: 1500 });
  console.log("ESPACE, candidature en attente (planning refusé) :", await lignesUtiles(page, 5));
  await page.close();
  // lien personnel expiré : la clé est reconnue (réglages publics lisibles), la candidature ne l'est plus
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: visiteur(["Config", "Reference"]), attente: 1500 });
  console.log("ESPACE, lien expiré :", await lignesUtiles(page, 2));
  await page.close();
  // lien sans clé : rien n'est lisible
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: visiteur([]), attente: 1500 });
  console.log("ESPACE, sans clé :", await lignesUtiles(page, 2));
  await page.close();
  // lien de recrutement expiré
  page = await ouvrir(browser, "formulaire-public/index.html", v, { avant: visiteur(["Config", "Reference", "Formulaires"]), attente: 1500 });
  console.log("RECRUTEMENT, lien expiré :", await lignesUtiles(page, 2));
  await page.close();
  // lien d'enquête expiré
  page = await ouvrir(browser, "enquete/index.html", v, { avant: visiteur(["Config", "Reference", "Formulaires"]), attente: 1500 });
  console.log("ENQUÊTE, lien expiré :", await lignesUtiles(page, 2));
  await page.close();

  // --- création d'un stage avec son département (un compte départemental n'a que ses départements) ---
  page = await ouvrir(browser, "gestion-stages/index.html", doc, { attente: 1500 });
  await page.evaluate(() => openCreateStageModal());
  await page.waitForTimeout(300);
  await page.selectOption("#csAcademie", "1");
  await page.dispatchEvent("#csAcademie", "change");
  console.log("CRÉATION — départements proposés :", await page.$$eval("#csDepartements option", (o) => o.map((x) => x.value).join(", ")));
  await page.fill("#csIntitule", "F1 Loire");
  await page.selectOption("#csNiveau", "4");
  await page.fill("#csDepartement", "Loire");
  await page.fill("#csDebut", "2027-02-01");
  await page.fill("#csFin", "2027-02-03");
  await page.click("#csSubmit");
  await page.waitForTimeout(800);
  const cree = lignes(await docDe(page), "BD_Stages2").find((s) => s.Intitule === "F1 Loire");
  console.log("CRÉATION — stage écrit :", JSON.stringify(cree && { Reference: cree.Reference_de_stage, Departement: cree.Departement_de_formation, Statut: cree.Statut_du_stage }));

  // --- enquête : une note facultative laissée vide (0 dans Grist) ne compte pas dans la moyenne ---
  await page.evaluate(async () => {
    await DocFPGC.applyUserActions([
      ["UpdateRecord", "Enquete_de_satisfaction", 1, { Note_intervenants: 4 }],
      ["UpdateRecord", "Enquete_de_satisfaction", 2, { Note_intervenants: 0 }],
    ]);
    await loadTable("Enquete_de_satisfaction");
    state.route = "stage";
    state.stageId = 3;
    state.stageTab = "satisfaction";
    render();
  });
  await page.waitForTimeout(400);
  console.log("ENQUÊTE — moyennes :", (await page.$$eval(".stat-tile", (t) => t.map((x) => x.innerText.replace(/\s+/g, " ")))).join(" | "));
  await page.close();
  await browser.close();
})();
