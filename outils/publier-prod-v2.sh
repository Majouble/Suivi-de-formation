#!/bin/sh
# Fige la version de développement v2 (v2/) dans prod-v2/, l'adresse utilisée par les documents en production.
# prod/ reste la production de la v1 tant que la bascule n'est pas faite (voir v2/README.md, « Mise en production »).
# Usage, depuis la racine du dépôt : sh outils/publier-prod-v2.sh
set -e
cd "$(dirname "$0")/.."
[ -f v2/commun/socle.js ] || { echo "v2/ introuvable" >&2; exit 1; }
version=$(sed -n 's/.*const VERSION = "\([^"]*\)".*/\1/p' v2/commun/socle.js)
case "$version" in *alpha*|*beta*|*dev*) echo "Version « $version » : une version de test ne part pas en production." >&2; exit 1;; esac
if command -v node >/dev/null 2>&1; then node outils/versionner.js; else echo "node absent : numéro de version des pages non mis à jour" >&2; fi
rm -rf prod-v2
cp -R v2 prod-v2
grep -rl "Suivi-de-formation/v2/" prod-v2 | while read -r f; do
  sed -i.bak 's#Suivi-de-formation/v2/#Suivi-de-formation/prod-v2/#g' "$f" && rm -f "$f.bak"
done
{
  echo "# Suivi FPGC v2 — production ($version)"
  echo
  echo "Copie figée de \`v2/\`, produite par \`outils/publier-prod-v2.sh\`. Ne pas modifier ce dossier à la main :"
  echo "les changements se font dans \`v2/\`, puis on republie."
  echo
  sed '1d' v2/README.md | sed 's#Suivi-de-formation/v2/#Suivi-de-formation/prod-v2/#g'
} > prod-v2/README.md
echo "prod-v2/ = $version"
echo "Retour arrière possible ensuite : sh outils/revenir-prod-v2.sh <version>"
