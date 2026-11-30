// Reprise du pilotage v1 : installation des indicateurs (colonnes formules), calcul des formules par l'interprète
// formules.py (aucun serveur Grist ici), puis tableau « Pilotage de la formation » affiché avec ces valeurs.
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { __C, ouvrir, docDe, lignes, texte, prepare } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  const entree = path.join(__C.sorties, "indicateurs-entree.json"), sortie = path.join(__C.sorties, "indicateurs-sortie.json");
  fs.writeFileSync(entree, JSON.stringify(doc));
  const erreurs = execFileSync("python3", [path.join(__dirname, "formules.py"), entree, sortie]).toString().trim();
  console.log("ERREURS DE FORMULES :", erreurs || "aucune");
  const d = JSON.parse(fs.readFileSync(sortie, "utf8"));
  const voir = (t, cols, filtre = () => true) => lignes(d, t).filter(filtre).map((l) => cols.map((c) => `${c}=${JSON.stringify(l[c])}`).join(" ")).join("\n  ");
  console.log("ÉTABLISSEMENTS :\n  " + voir("Etablissements_education_nationale", ["UAI", "Type_etablissement", "Cible_formation", "Postes_couverts", "Personnels_formes", "Taux_de_couverture", "Au_moins_un_forme", "Departement_nom"]));
  console.log("DÉPARTEMENTS (Lyon, Dijon) :\n  " + voir("Departements", ["Code", "Nom", "Academie", "Etablissements_cibles", "Cible_formation", "Postes_couverts", "Personnels_formes", "Etablissements_avec_forme", "Taux_de_couverture", "Statut_couverture"], (l) => ["001", "069", "021", "042"].includes(l.Code)));
  console.log("DÉPARTEMENTS sans académie :", lignes(d, "Departements").filter((l) => !l.Academie).map((l) => l.Nom).join(", ") || "aucun", "| total :", lignes(d, "Departements").length);
  console.log("ACADÉMIES :\n  " + voir("Reference", ["Academie", "Cible_formation", "Postes_couverts", "Taux_de_couverture", "Statut_couverture"]));
  console.log("STAGES :\n  " + voir("BD_Stages2", ["Intitule", "Annee_scolaire", "Stagiaires_formes", "Reponses_enquete", "Taux_de_reponse", "Recrutement_valide", "Enquete_valide"]));
  console.log("CANDIDATS (année) :", lignes(d, "Candidats_du_stage").map((c) => `${c.Nom}:${c.Annee_scolaire}:${c.Lien_valide}`).join(" "));
  console.log("OBJECTIFS :\n  " + voir("Objectifs_previsionnels", ["Annee", "Stages_prevus", "Stages_realises", "Taux_stages", "Statut_stages", "Personnels_a_former_prevus", "Personnels_formes", "Taux_personnels", "Statut_personnels"]));
  console.log("ANNUAIRE (département) :", lignes(d, "Annuaire_FPGC").map((a) => `${a.Nom}:${a.Departement_d_affectation}`).join(" "));
  const tdb = JSON.parse(lignes(d, "Config").find((l) => l.Cle === "tableau_de_bord").Valeur);
  console.log("TABLEAUX :", tdb.tableaux.map((t) => `${t.id} (${t.publie.blocks.length} blocs)`).join(", "));
  // affichage du tableau de pilotage (valeurs calculées injectées dans le faux Grist)
  const page = await ouvrir(browser, "tableau-de-bord/index.html", d, { tableLiee: "BD_Stages2", attente: 2500 });
  const rendu = await page.evaluate(() => {
    const z = document.getElementById("tableau-de-bord").cloneNode(true);
    z.querySelectorAll("select, option, details, .ed, .editor, [hidden], button, script, style").forEach((e) => e.remove());
    return z.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
  });
  console.log("LECTURE (" + rendu.length + " lignes) :\n  " + rendu.slice(0, 70).join("\n  "));
  console.log("POINTS SUR LA CARTE :", await page.$$eval("#tableau-de-bord svg circle", (c) => c.length));
  await page.close();
  await browser.close();
})();
