// Revue du 14/12 (2.0.0-alpha.3) : liens refusés par les règles d'accès (lien expiré, candidat en attente : pages
// publiques sans erreur technique), création d'un stage avec son département (compte départemental), moyennes de
// l'enquête sans les notes laissées vides, formules de dates d'un autre type, installation sans référentiel des
// établissements ; éligibilité calculée par Grist sur tout l'historique (stage F2 à Dijon, candidats formés F1 à Lyon),
// niveaux de formation réglés dans l'administration ; effacement, après la clôture, des réponses utiles au seul
// déroulement du stage.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { __C, ouvrir, docDe, lignes, colonnes, colonne, texte, prepare, vueVisiteur } = require("./outils-test");
const { documentV17, jour } = require("./donnees/document-v17");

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
// Nouvelle ligne (format en colonnes du faux Grist) ; rend son numéro
function ajouterLigne(doc, table, champs) {
  const t = doc.__data[table], id = Math.max(0, ...t.id) + 1;
  for (const c of Object.keys(champs)) if (!t[c]) t[c] = t.id.map(() => null);
  t.id.push(id);
  for (const c of Object.keys(t)) if (c !== "id") t[c].push(c in champs ? champs[c] : null);
  return id;
}
// Type d'une colonne du document (métadonnées du faux Grist)
function typer(doc, table, col, type) {
  const T = doc._grist_Tables, C = doc._grist_Tables_column, ref = T.id[T.tableId.indexOf(table)];
  C.type[C.colId.findIndex((c, k) => c === col && C.parentId[k] === ref)] = type;
}

// Nouvelle colonne de données (métadonnées et valeurs vides du faux Grist)
function ajouterColonne(doc, table, col, type) {
  const T = doc._grist_Tables, C = doc._grist_Tables_column;
  C.id.push(Math.max(0, ...C.id) + 1);
  C.parentId.push(T.id[T.tableId.indexOf(table)]);
  C.colId.push(col);
  C.type.push(type);
  C.label.push(col);
  C.isFormula.push(false);
  C.formula.push("");
  C.widgetOptions.push("");
  doc.__data[table][col] = doc.__data[table].id.map(() => null);
}

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  let page;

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
  page = await ouvrir(browser, "admin/index.html", sansEtablissements);
  console.log("INSTALLATION SANS ÉTABLISSEMENTS :", (await texte(page, "#plan")).split("\n").filter((l) => /Departements/.test(l)).join(" | "));
  await page.click("#btn-appliquer");
  await page.waitForTimeout(1500);
  console.log("INSTALLATION SANS ÉTABLISSEMENTS — colonnes de Departements :", colonnes(await docDe(page), "Departements").join(", "));
  await page.close();

  // --- éligibilité calculée par Grist : stage F2 à Dijon, historique dans tout le document ---
  const avecF2 = JSON.parse(JSON.stringify(doc));
  const debut = Date.parse("2027-02-10T09:00:00+01:00") / 1000;
  const stageF2 = ajouterLigne(avecF2, "BD_Stages2", { Reference_de_stage: "0710022027", Intitule: "F2 Dijon février", Academie_de_formation: 2, Niveau_du_stage: 5, Statut_du_stage: "Brouillon", Date_de_debut_de_session: debut, Date_de_fin_de_session: debut + 2 * 86400, Effectif_theorique: 10 });
  poser(avecF2, "Annuaire_FPGC", 3, { References_de_stage: "1015031026" }); // Marc ROUX : F1 à Lyon (code 10 de la référence)
  poser(avecF2, "Annuaire_FPGC", 2, { References_de_stage: "1015031026, 0712012026" }); // Luc PETIT : F1 puis F2 (code 20)
  for (const [Nom, Prenom, Mel] of [["BERNARD", "Anne", "a.bernard@ac-lyon.fr"], ["ROUX", "Marc", "M.Roux@ac-lyon.fr"], ["GIRARD", "Tom", "t.girard@ac-dijon.fr"], ["NOUVELLE", "Zoé", "z.nouvelle@ac-dijon.fr"], ["PETIT", "Luc", "l.petit@ac-lyon.fr"]])
    ajouterLigne(avecF2, "Candidats_du_stage", { Stage: stageF2, Nom, Prenom, Mel, Statut: "Candidat" });
  const eligibles = calculer(avecF2, "revue-specifications-eligibilite");
  console.log("ÉLIGIBILITÉ — erreurs de formules :", eligibles.erreurs);
  console.log("ÉLIGIBILITÉ (formule) :", lignes(eligibles.doc, "Candidats_du_stage").filter((c) => c.Stage === stageF2).map((c) => `${c.Prenom} ${c.Nom} : ${c.Eligibilite}`).join(" | "));
  // compte de Dijon : il ne lit que l'annuaire, les stages et les candidatures de son académie
  const vueDijon = (d) => vueVisiteur(d, { Annuaire_FPGC: (a) => a.Academie_d_affectation === 2, BD_Stages2: (s) => s.Academie_de_formation === 2, Candidats_du_stage: (c) => c.Stage === stageF2 });
  const verdicts = async (d) => {
    const p = await ouvrir(browser, "gestion-stages/index.html", d, { avant: "window.__VISITEUR__=true;", attente: 1500 });
    const textes = await p.evaluate((id) => {
      const stage = byId("BD_Stages2", id);
      return candidatesForStage(id).map((c) => `${c.Prenom} : ${eligibiliteVerdict(c, stage).status}`);
    }, stageF2);
    await p.close();
    return textes.join(" | ");
  };
  console.log("ÉLIGIBILITÉ vue de Dijon, avec la formule :", await verdicts(vueDijon(eligibles.doc)));
  const sansFormule = vueDijon(eligibles.doc);
  sansFormule.__data.Candidats_du_stage.Eligibilite = sansFormule.__data.Candidats_du_stage.id.map(() => null);
  console.log("ÉLIGIBILITÉ vue de Dijon, recherche dans l'annuaire visible (avant) :", await verdicts(sansFormule));
  // niveaux de formation réglés dans l'administration : F2 sans prérequis, code 22
  page = await ouvrir(browser, "admin/index.html", doc);
  await page.click("nav button[data-onglet=configuration]");
  await page.waitForTimeout(800);
  console.log("NIVEAUX — tableau :", (await page.$$eval("tr[data-niveau]", (t) => t.map((x) => `${x.dataset.niveau} ${x.querySelector(".niv-code").value} ← ${x.querySelector(".niv-prerequis").value || "aucun"}${x.querySelector(".badge") ? " (absent du référentiel)" : ""}`))).join(" | "));
  await page.selectOption('tr[data-niveau="F2"] .niv-prerequis', "");
  await page.fill('tr[data-niveau="F2"] .niv-code', "22");
  await page.click("#btn-formation");
  await page.waitForTimeout(1200);
  console.log("NIVEAUX — statut :", await texte(page, "#statut-formation"));
  let apres = await docDe(page);
  const formation = JSON.parse(lignes(apres, "Config").find((l) => l.Cle === "formation").Valeur);
  console.log("NIVEAUX — Config › formation :", JSON.stringify(formation.niveaux.F2), "| seuil", formation.seuilAssiduite);
  console.log("NIVEAUX — formule :", colonne(apres, "Candidats_du_stage", "Eligibilite").formula.split("\n").filter((l) => /^(PREREQUIS|CODES)/.test(l)).join(" | "));
  await page.fill('tr[data-niveau="F1"] .niv-code', "2");
  await page.click("#btn-formation");
  await page.waitForTimeout(400);
  console.log("NIVEAUX — code invalide :", await texte(page, "#statut-formation"));
  await page.close();
  // le code réglé fait la référence d'un stage créé ensuite
  page = await ouvrir(browser, "gestion-stages/index.html", apres, { attente: 1500 });
  console.log("NIVEAUX — référence d'un stage F2 créé ensuite :", await page.evaluate(() => generateReference("07", Date.parse("2027-03-01T09:00:00+01:00") / 1000, "F2")));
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

  // --- clôture : réponses utiles au seul déroulement du stage effacées, candidature et droit à l'image conservés ---
  const logistique = JSON.parse(JSON.stringify(doc));
  for (const [col, type] of [["Telephone_portable", "Text"], ["Besoin_hebergement", "Bool"], ["Date_de_naissance", "Date"], ["Droit_a_limage", "Choice"]])
    ajouterColonne(logistique, "Candidats_du_stage", col, type);
  for (const id of [1, 3, 4]) poser(logistique, "Candidats_du_stage", id, { Telephone_portable: "06 12 34 56 78", Besoin_hebergement: true, Date_de_naissance: jour("1980-05-04"), Droit_a_limage: "Accepte" });
  page = await ouvrir(browser, "gestion-stages/index.html", logistique, { attente: 1500 });
  for (const stageId of [1, 3]) {
    await page.evaluate((id) => { state.route = "stage"; state.stageId = id; state.stageTab = "cloture"; render(); }, stageId);
    await page.waitForTimeout(300);
    console.log(`CLÔTURE — stage ${stageId} :`, await texte(page, "#purgeEtat"), "| bouton", (await page.$eval("#btnPurger", (b) => b.disabled)) ? "grisé" : "actif");
  }
  page.once("dialog", (d) => d.accept());
  await page.click("#btnPurger");
  await page.waitForTimeout(800);
  console.log("CLÔTURE — après effacement :", await texte(page, "#purgeEtat"), "| bouton", (await page.$eval("#btnPurger", (b) => b.disabled)) ? "grisé" : "actif");
  console.log("CLÔTURE — candidatures :", lignes(await docDe(page), "Candidats_du_stage").filter((c) => [1, 3, 4].includes(c.id)).map((c) => `${c.Nom} (${c.Statut}) ${JSON.stringify([c.Telephone_portable, c.Besoin_hebergement, c.Date_de_naissance, c.Droit_a_limage])}`).join(" | "));
  await page.close();
  await browser.close();
})();
