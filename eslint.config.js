// Analyse du code des widgets v2 (ESLint) : npm run analyse
// Repris de PRISME. Les widgets sont des pages classiques (pas de modules) : chaque fichier publie ce qu'il partage
// sur window (Socle, Donnees…). Les noms partagés sont déclarés ci-dessous, pour que l'analyse signale toute autre
// variable globale, presque toujours une faute de frappe.
// Les widgets découpés en plusieurs fichiers (DOSSIERS_DECOUPES) forment un seul script : ce que chaque fichier
// déclare au premier niveau est visible des autres. Ces noms sont relevés dans les fichiers eux-mêmes.
"use strict";
const js = require("@eslint/js");
const globals = require("globals");
const html = require("eslint-plugin-html");
const espree = require("espree");
const fs = require("fs");
const path = require("path");

const DOSSIERS_DECOUPES = ["v2/gestion-stages"];

function nomsDePremierNiveau(fichier) {
  const ast = espree.parse(fs.readFileSync(fichier, "utf8"), { ecmaVersion: "latest" });
  const noms = (p) =>
    !p
      ? []
      : p.type === "Identifier"
        ? [p.name]
        : p.type === "ObjectPattern"
          ? p.properties.flatMap((x) => noms(x.value || x.argument))
          : p.type === "ArrayPattern"
            ? p.elements.flatMap(noms)
            : p.type === "AssignmentPattern"
              ? noms(p.left)
              : p.type === "RestElement"
                ? noms(p.argument)
                : [];
  return ast.body.flatMap((st) =>
    st.type === "VariableDeclaration"
      ? st.declarations.flatMap((d) => noms(d.id))
      : st.id && (st.type === "FunctionDeclaration" || st.type === "ClassDeclaration")
        ? [st.id.name]
        : [],
  );
}
const fichiersJs = (dossier) =>
  fs.existsSync(dossier)
    ? fs
        .readdirSync(dossier, { withFileTypes: true })
        .flatMap((e) =>
          e.isDirectory() ? fichiersJs(path.join(dossier, e.name)) : e.name.endsWith(".js") ? [path.join(dossier, e.name)] : [],
        )
    : [];

const PARTAGES = [
  "grist",
  "Outils",
  "Donnees",
  "Socle",
  "SocleTheme",
  "MenuDeroulant",
  "Tableur",
  "References",
  "Geo",
  "GEO_FOND",
  "TableauDeBord",
  "Onglets",
  "Admin",
  "OngletAcces",
  "OngletPages",
  "OngletTableauDeBord",
  "SocleMarque",
  "DocFPGC",
  "FormulairesDefaut",
  "NormalisationFPGC",
  "VERSION_FPGC",
];

module.exports = [
  { ignores: ["**/vendor/**", "node_modules/**", "tests/**", "tests-v2/**", "prod/**", "prod-v2/**", "*.js", "!eslint.config.js", "accueil-espace/**", "commun/**", "donnees-personnelles/**", "enquete-satisfaction/**", "espace-stagiaire/**", "formulaire-public/**", "gestion-acces/**", "gestion-stage-fpgc/**", "pilotage-academique/**"] },
  js.configs.recommended,
  {
    files: ["v2/**/*.js", "v2/**/*.html"],
    plugins: { html },
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "script",
      globals: { ...globals.browser, ...Object.fromEntries(PARTAGES.map((n) => [n, "readonly"])) },
    },
    rules: {
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
      "no-control-regex": "off",
      "no-empty": ["warn", { allowEmptyCatch: true }],
    },
  },
  ...DOSSIERS_DECOUPES.map((dossier) => ({
    files: [`${dossier}/**/*.js`],
    languageOptions: {
      globals: Object.fromEntries(fichiersJs(path.join(__dirname, dossier)).flatMap(nomsDePremierNiveau).map((n) => [n, "writable"])),
    },
    rules: {
      "no-redeclare": ["error", { builtinGlobals: false }],
      "no-unused-vars": ["warn", { vars: "local", args: "none", caughtErrors: "none", ignoreRestSiblings: true }],
    },
  })),
  {
    // repris de la v1, aussi chargé par Node dans les tests ; espaces insécables voulus dans ses expressions
    files: ["v2/commun/normalisation.js", "v2/tableau-de-bord/episodes.js"],
    languageOptions: { globals: { module: "readonly" } },
    rules: { "no-irregular-whitespace": "off" },
  },
  {
    files: ["outils/**/*.js", "eslint.config.js"],
    languageOptions: { ecmaVersion: "latest", sourceType: "commonjs", globals: globals.node },
  },
];
