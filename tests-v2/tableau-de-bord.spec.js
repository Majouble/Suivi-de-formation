// Lot 6 : tableau de bord commun (repris de PRISME). L'atelier de l'administration s'ouvre sur la table des stages ;
// un tableau publié s'affiche dans le widget de lecture, sur les lignes que le compte peut lire.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, prepare } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  // atelier
  let page = await ouvrir(browser, "admin/index.html", doc, { tableLiee: "Administration" });
  await page.click("nav button[data-onglet=onglet-tdb]");
  await page.waitForTimeout(1500);
  console.log("ATELIER — barre :", (await texte(page, "#onglet-tdb .tdb-barre-admin")).split("\n").filter(Boolean).join(" | ").slice(0, 200));
  console.log("ATELIER — tables proposées :", await page.$$eval("#tdb-choix option", (o) => o.map((x) => x.textContent).join(", ")));
  await page.close();
  // premier tableau de bord créé par l'installation
  console.log("CONFIG tableau_de_bord :", JSON.parse(lignes(doc, "Config").find((l) => l.Cle === "tableau_de_bord").Valeur).tableaux.map((t) => `${t.nom} (${t.publie.blocks.length} blocs)`).join(", "));
  page = await ouvrir(browser, "tableau-de-bord/index.html", doc, { tableLiee: "BD_Stages2", attente: 2000 });
  console.log("LECTURE :", (await texte(page, "#tableau-de-bord")).split("\n").filter(Boolean).slice(0, 10).join(" | "));
  console.log("MESSAGE :", await texte(page, "#tdb-message"));
  await page.close();
  await browser.close();
})();
