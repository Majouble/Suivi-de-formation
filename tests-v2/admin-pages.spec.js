// Lot 7 : onglet Pages (création des pages des widgets, numéros dans Config › pages, liens calculés mis à jour) et
// page d'accueil (liens vers les pages, d'après Config).
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, colonne, prepare } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  let page = await ouvrir(browser, "admin/index.html", doc);
  await page.click("nav button[data-onglet=pages]");
  await page.waitForTimeout(600);
  console.log("AVANT :\n" + (await texte(page, "#pages table")));
  await page.click("#btn-pages-toutes");
  await page.waitForTimeout(2500);
  console.log("STATUT :", await texte(page, "#statut-pages"));
  const d = await docDe(page);
  const pages = JSON.parse(lignes(d, "Config").find((l) => l.Cle === "pages").Valeur);
  console.log("PAGES :", JSON.stringify(pages));
  const sections = lignes({ __data: { S: d._grist_Views_section } }, "S").map((s) => { const v = JSON.parse(JSON.parse(s.options).customView); return `${s.parentId}:${v.url.replace(/^.*\/v2\//, "")}:${v.access}`; });
  console.log("SECTIONS :", sections.join(" "));
  console.log("LIEN RECRUTEMENT :", colonne(d, "BD_Stages2", "Lien_recrutement").formula.split("\n").pop());
  console.log("LIEN ESPACE :", colonne(d, "Candidats_du_stage", "Lien_espace").formula.split("\n").pop());
  await page.close();
  // accueil
  page = await ouvrir(browser, "accueil/index.html", d, { attente: 1200 });
  const liens = await page.$$eval("a[href]", (a) => a.map((x) => `${x.textContent.trim().slice(0, 30)} → ${x.getAttribute("href")}`));
  console.log("ACCUEIL — liens :\n  " + liens.join("\n  "));
  await page.close();
  // données personnelles (sans accès au document)
  page = await ouvrir(browser, "donnees-personnelles/index.html", d, { attente: 500 });
  console.log("DONNÉES PERSONNELLES :", (await texte(page, "h1")).slice(0, 80), "| version :", await texte(page, ".pied-version"));
  await page.close();
  await browser.close();
})();
