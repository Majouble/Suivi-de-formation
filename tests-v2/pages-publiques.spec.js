// Lot 3 et 5 : pages publiques sur le document installé, vues par un visiteur muni d'un lien (pas d'accès aux
// métadonnées de Grist : structure lue dans Config › schema). Questions lues dans la table Formulaires.
const { chromium } = require("playwright");
const { __C, ouvrir, docDe, lignes, texte, prepare, vueVisiteur } = require("./outils-test");
const { documentV17 } = require("./donnees/document-v17");

(async () => {
  const browser = await chromium.launch({ executablePath: __C.chromium });
  const doc = await prepare(browser, documentV17());
  console.log("FORMULAIRES :", JSON.stringify(lignes(doc, "Formulaires").map((f) => [f.Nom, f.Genre, f.Table, JSON.parse(f.Publie).questions.length])));
  // --- recrutement : le visiteur ne lit que le stage 1 ---
  const tables = ["BD_Stages2", "Reference", "Config", "Formulaires", "Candidats_du_stage"];
  let v = vueVisiteur(doc, { BD_Stages2: (s) => s.id === 1, Config: (c) => ["general", "pages", "roles", "schema"].includes(c.Cle), Candidats_du_stage: () => false });
  let page = await ouvrir(browser, "formulaire-public/index.html", v, { avant: `window.__VISITEUR__=true;window.__VISIBLES__=${JSON.stringify(tables)};`, attente: 1500 });
  const titres = await page.$$eval("h2, h3, legend", (e) => e.map((x) => x.textContent.trim()).filter(Boolean));
  console.log("RECRUTEMENT — titres :", titres.slice(0, 12).join(" | "));
  const champs = await page.$$eval("[data-q-id]", (e) => e.map((x) => x.getAttribute("data-q-id")));
  console.log("RECRUTEMENT — questions :", [...new Set(champs)].join(","));
  // remplir les champs obligatoires visibles
  await page.evaluate(() => {
    const val = (el) => {
      if (el.type === "checkbox") el.checked = true;
      else if (el.tagName === "SELECT") el.selectedIndex = el.options.length > 1 ? 1 : 0;
      else if (el.type === "date") el.value = "1980-05-04";
      else if (el.type === "datetime-local") el.value = "2026-12-03T08:00";
      else if (el.type === "email") el.value = "nouvelle.candidate@ac-lyon.fr";
      else el.value = el.name && /mel|mail/i.test(el.name) ? "nouvelle.candidate@ac-lyon.fr" : "Valeur test";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    };
    document.querySelectorAll("main input, main select, main textarea, #app input, #app select, #app textarea, body input, body select, body textarea").forEach((el) => { if (!el.disabled && el.type !== "hidden" && el.type !== "submit") val(el); });
  });
  const bouton = await page.$("#pf-submit");
  if (bouton) { await bouton.click(); await page.waitForTimeout(1500); }
  console.log("RECRUTEMENT — statut :", await texte(page, "#pf-status"));
  console.log("RECRUTEMENT — après envoi :", (await texte(page, "body")).split("\n").filter((l) => /merci|envoy|enregistr|erreur/i.test(l)).slice(0, 3).join(" | "));
  let d = await docDe(page);
  const cand = lignes(d, "Candidats_du_stage");
  console.log("CANDIDATURE ÉCRITE :", JSON.stringify(cand.map((c) => ({ Stage: c.Stage, Nom: c.Nom, Mel: c.Mel, Statut: c.Statut, Fonction: c.Fonction, UUID: !!c.UUID_personnel }))));
  await page.close();
  // --- enquête : stage 1 par sa clé d'enquête ---
  v = vueVisiteur(doc, { BD_Stages2: (s) => s.id === 1, Config: (c) => ["general", "pages", "roles", "schema"].includes(c.Cle), Planning_du_stage: (p) => p.Stage === 1 });
  page = await ouvrir(browser, "enquete/index.html", v, { avant: `window.__VISITEUR__=true;window.__VISIBLES__=${JSON.stringify(["BD_Stages2", "Reference", "Config", "Formulaires", "Planning_du_stage", "Enquete_de_satisfaction", "Satisfaction_modules"])};`, attente: 1500 });
  console.log("ENQUÊTE — questions :", (await page.$$eval("[data-q-id]", (e) => [...new Set(e.map((x) => x.getAttribute("data-q-id")))])).join(","));
  await page.evaluate(() => {
    document.querySelectorAll("input[type=radio]").forEach((r) => { const nom = r.name; if (!document.querySelector(`input[name="${nom}"]:checked`)) r.checked = true; });
    document.querySelectorAll("select").forEach((s) => (s.selectedIndex = s.options.length > 1 ? 1 : 0));
    document.querySelectorAll("textarea").forEach((t) => (t.value = "Très bien"));
  });
  const b2 = await page.$("#sf-submit");
  if (b2) { await b2.click(); await page.waitForTimeout(1500); }
  console.log("ENQUÊTE — statut :", await texte(page, "#sf-status"));
  d = await docDe(page);
  console.log("ENQUÊTE ÉCRITE :", JSON.stringify(lignes(d, "Enquete_de_satisfaction").map((e) => ({ Stage: e.Stage, Note_globale: e.Note_globale, Commentaire: e.Commentaire }))), "| modules :", lignes(d, "Satisfaction_modules").length);
  await page.close();
  // --- espace stagiaire : Claire (clé personnelle) ---
  v = vueVisiteur(doc, { Candidats_du_stage: (c) => c.id === 1, BD_Stages2: (s) => s.id === 1, Config: (c) => ["general", "pages", "roles", "schema"].includes(c.Cle), Planning_du_stage: (p) => p.Stage === 1, Emargement_du_stage: () => true });
  page = await ouvrir(browser, "espace-stagiaire/index.html", v, { avant: `window.__VISITEUR__=true;window.__VISIBLES__=${JSON.stringify(["Candidats_du_stage", "BD_Stages2", "Config", "Planning_du_stage", "Emargement_du_stage", "Intervenants_du_stage", "Reference"])};`, attente: 1500 });
  console.log("ESPACE STAGIAIRE :", (await texte(page, "body")).split("\n").filter(Boolean).slice(0, 8).join(" | "));
  await page.close();
  await browser.close();
})();
