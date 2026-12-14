// Revue du 13/12 (2.0.0-alpha.2) : comptes du personnel qui ne sont pas propriétaires (Grist leur cache les métadonnées
// _grist_*) et liens à clé. Attendu : copie de la structure pour le personnel, sans la page d'administration ; gestion
// des stages ouverte et tableau de bord rendu comme pour un propriétaire ; validité du lien personnel réservée aux
// candidatures retenues (formules.py) ; espace d'un candidat sans décision limité à l'état de sa candidature ; stagiaire
// reconnu malgré un camarade visible (cellules masquées) ; planning de son sous-groupe ; publipostage CSV ; liste
// d'attente ; fiche Sécurité.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { __C, ouvrir, docDe, lignes, texte, prepare, vueVisiteur } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

// Valeur d'une cellule du document (format en colonnes du faux Grist)
const poser = (doc, table, id, champs) => {
  const t = doc.__data[table], i = t.id.indexOf(id);
  for (const [c, v] of Object.entries(champs)) { if (!t[c]) t[c] = t.id.map(() => null); t[c][i] = v; }
};
const CONFIG_PUBLIQUE = ["general", "pages", "roles", "schema"];

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  const copie = JSON.parse(lignes(doc, "Config").find((l) => l.Cle === "schema_personnel").Valeur);
  console.log("COPIE PERSONNEL :", Object.keys(copie.tables).length, "tables | Administration :", copie.tables.Administration ? "présente" : "absente", "| Annuaire_FPGC :", copie.tables.Annuaire_FPGC ? `${copie.tables.Annuaire_FPGC.length} colonnes` : "absente");

  // --- validité des liens (formules du socle calculées par formules.py) ---
  poser(doc, "Candidats_du_stage", 2, { UUID_personnel: "cle-paul-0000-0000-0000-000000000000" });
  const entree = path.join(__C.sorties, "revue-securite-entree.json"), sortie = path.join(__C.sorties, "revue-securite-sortie.json");
  fs.writeFileSync(entree, JSON.stringify(doc));
  const erreurs = execFileSync("python3", [path.join(__dirname, "formules.py"), entree, sortie]).toString().trim();
  const calcule = JSON.parse(fs.readFileSync(sortie, "utf8"));
  console.log("ERREURS DE FORMULES :", erreurs || "aucune");
  console.log("LIEN PERSONNEL VALABLE :", lignes(calcule, "Candidats_du_stage").map((c) => `${c.Prenom} (${c.Statut}${c.UUID_personnel ? ", clé" : ""}) : ${c.Lien_valide}`).join(" | "));

  // --- gestion des stages, compte du personnel non propriétaire : métadonnées refusées, tables lisibles ---
  const personnel = "window.__VISITEUR__=true;";
  let page = await ouvrir(browser, "gestion-stages/index.html", calcule, { avant: personnel, attente: 1500 });
  console.log("GESTION (personnel) :", (await texte(page, "#main")).split("\n").filter(Boolean).slice(0, 4).join(" | "));
  // liens du stage, publipostage, liste d'attente (stage 1 : effectif 2, Claire stagiaire, Paul candidat)
  await page.evaluate(() => { state.route = "stage"; state.stageId = 1; state.stageTab = "preparation"; render(); });
  await page.waitForTimeout(400);
  console.log("LIENS DU STAGE :", (await texte(page, "#main")).split("\n").filter((l) => /^(Recrutement|Enquête de satisfaction|Liens personnels)|valable|échu|sans décision|Durée/.test(l)).join(" | "));
  const csv = await page.evaluate(() => csvPublipostage(byId("BD_Stages2", 1)));
  console.log("PUBLIPOSTAGE :\n  " + csv.replace(/^﻿/, "").trim().split("\r\n").join("\n  "));
  await page.evaluate(async () => {
    await DocFPGC.applyUserActions([["AddRecord", "Candidats_du_stage", null, { Stage: 1, Nom: "=CMD()", Prenom: "Zoé", Mel: "zoe@ac-lyon.fr", Statut: "Liste d'attente" }]]);
    await DocFPGC.applyUserActions([["UpdateRecord", "Candidats_du_stage", 2, { Statut: "Non retenu" }]]);
    await loadTable("Candidats_du_stage");
    state.stageTab = "stagiaires";
    render();
  });
  await page.waitForTimeout(400);
  console.log("LISTE D'ATTENTE :", (await texte(page, "#main")).split("\n").filter((l) => /place\(s\) à proposer|Remonter/.test(l)).join(" | "));
  await page.click("#attenteRemonter");
  await page.waitForTimeout(500);
  console.log("APRÈS REMONTÉE :", JSON.stringify(lignes(await docDe(page), "Candidats_du_stage").filter((c) => c.Stage === 1).map((c) => [c.Prenom, c.Statut])));
  console.log("CSV NEUTRALISÉ :", (await page.evaluate(() => csvPublipostage(byId("BD_Stages2", 1)))).split("\r\n").find((l) => l.includes("Zoé")));
  await page.close();

  // --- tableau de bord : même rendu pour un compte non propriétaire que pour un propriétaire ---
  const rendu = async (avant) => {
    const p = await ouvrir(browser, "tableau-de-bord/index.html", calcule, { tableLiee: "BD_Stages2", attente: 2500, avant });
    const lignesRendu = await p.evaluate(() => {
      const z = document.getElementById("tableau-de-bord").cloneNode(true);
      z.querySelectorAll("select, option, details, .ed, .editor, [hidden], button, script, style").forEach((e) => e.remove());
      return z.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
    });
    await p.close();
    return lignesRendu;
  };
  const proprietaire = await rendu(""), compte = await rendu(personnel);
  console.log("TABLEAU DE BORD (personnel) : même rendu que pour un propriétaire :", JSON.stringify(proprietaire) === JSON.stringify(compte) ? "oui" : "non", `(${compte.length} lignes)`);

  // --- espace : candidature sans décision (Paul, statut Candidat, muni de sa clé) ---
  const doc2 = JSON.parse(JSON.stringify(calcule));
  let v = vueVisiteur(doc2, { Candidats_du_stage: (c) => c.id === 2, BD_Stages2: (s) => s.id === 1, Config: (c) => CONFIG_PUBLIQUE.includes(c.Cle), Planning_du_stage: () => false, Emargement_du_stage: () => false, Intervenants_du_stage: () => false });
  const visiteur = (tables) => `window.__VISITEUR__=true;window.__VISIBLES__=${JSON.stringify(tables)};`;
  const TABLES_ESPACE = ["Candidats_du_stage", "BD_Stages2", "Config", "Planning_du_stage", "Emargement_du_stage", "Intervenants_du_stage", "Reference"];
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: visiteur(TABLES_ESPACE), attente: 1500 });
  console.log("ESPACE (candidature sans décision) :", (await texte(page, "body")).split("\n").filter(Boolean).slice(0, 6).join(" | "));
  await page.close();

  // --- espace : Claire (stagiaire, sous-groupe A) voit Paul, camarade du même sous-groupe, colonnes masquées ---
  const doc3 = JSON.parse(JSON.stringify(calcule));
  poser(doc3, "Candidats_du_stage", 2, { Statut: "Stagiaire", Sous_groupe: "A" });
  poser(doc3, "Planning_du_stage", 1, { Sous_groupe: "" });
  const pl = doc3.__data.Planning_du_stage;
  for (const [titre, groupe] of [["Atelier du sous-groupe A", "A"], ["Atelier du sous-groupe B", "B"]]) {
    pl.id.push(Math.max(...pl.id) + 1);
    for (const c of Object.keys(pl)) if (c !== "id") pl[c].push({ Stage: 1, Jour: pl.Jour[0], Heure_de_debut: "14:00", Duree: 120, Titre: titre, Sous_groupe: groupe }[c] ?? null);
  }
  v = vueVisiteur(doc3, { Candidats_du_stage: (c) => c.id === 1 || c.id === 2, BD_Stages2: (s) => s.id === 1, Config: (c) => CONFIG_PUBLIQUE.includes(c.Cle), Planning_du_stage: (p) => p.Stage === 1, Emargement_du_stage: () => false });
  // règle de colonne : sur la ligne d'un camarade, tout est masqué sauf Nom, Prénom, Sous_groupe, Stage
  const cands = v.__data.Candidats_du_stage, iPaul = cands.id.indexOf(2);
  for (const c of Object.keys(cands)) if (!["id", "Nom", "Prenom", "Sous_groupe", "Stage"].includes(c)) cands[c][iPaul] = ["C"];
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: visiteur(TABLES_ESPACE), attente: 1500 });
  const corps = (await texte(page, "body")).split("\n").filter(Boolean);
  console.log("ESPACE (stagiaire avec un camarade) :", corps.slice(0, 3).join(" | "));
  console.log("ESPACE — planning :", corps.filter((l) => /Définition|Atelier/.test(l)).join(" | "));
  console.log("ESPACE — sous-groupe :", corps.filter((l) => /MARTIN|DURAND|Claire|Paul/.test(l)).slice(0, 4).join(" | "));
  console.log("ESPACE — case « Se souvenir de moi » sur l'écran de connexion :", await page.evaluate(() => { state.phase = "connexion"; render(); const c = document.getElementById("cx-memoriser"); return c ? (c.checked ? "cochée" : "décochée") : "absente"; }));
  await page.close();

  // --- fiche Sécurité (administration, propriétaire) ---
  page = await ouvrir(browser, "admin/index.html", calcule);
  await page.click("nav button[data-onglet=securite]");
  await page.waitForTimeout(1000);
  const fiche = (await texte(page, "#securite")).split("\n").filter(Boolean);
  console.log("SÉCURITÉ — titres :", fiche.filter((l) => /^(Sécurité du document|Principe|Ce que permet|État à cette heure|Points relevés|Limites connues|Vérifications)/.test(l)).join(" | "));
  console.log("SÉCURITÉ — état :", fiche.filter((l) => /^(Règles d'accès|Liens de recrutement ouverts|Liens d'enquête ouverts|Liens personnels valables)/.test(l)).join(" | "));
  console.log("SÉCURITÉ — points :", fiche.filter((l) => /clé\(s\)|échéance|prolongé|Aucune anomalie|validité/.test(l) && !/^(Une clé|Personnes|Un lien)/.test(l)).join(" | "));
  await page.close();
  await browser.close();
})();
