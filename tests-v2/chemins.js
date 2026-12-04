// Chemins des scénarios : dépôt, données d'essai, sorties, navigateur (CHROMIUM : chemin d'un Chromium déjà installé).
const path = require("path"), fs = require("fs");
const ici = __dirname, racine = path.resolve(ici, ".."), donnees = path.join(ici, "donnees");
const sorties = process.env.SORTIES || path.join(ici, "sorties");
fs.mkdirSync(sorties, { recursive: true });
process.chdir(ici);
module.exports = { ici, racine, donnees, sorties, chromium: process.env.CHROMIUM || (fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : undefined) };
