#!/bin/sh
# Remet prod-v2/ dans l'état d'une version publiée, sans toucher au développement.
# Usage, depuis la racine du dépôt :
#   sh outils/revenir-prod-v2.sh          liste des versions publiées
#   sh outils/revenir-prod-v2.sh 2.0.0    remet prod-v2/ en 2.0.0
# Puis : git commit -m "Retour de prod à 2.0.0" && git push   (GitHub Pages suit en quelques minutes).
set -e
cd "$(dirname "$0")/.."
versions() { git log --format=%H -- prod-v2/commun/socle.js | while read -r c; do
  v=$(git show "$c:prod-v2/commun/socle.js" 2>/dev/null | sed -n 's/.*const VERSION = "\([0-9][0-9.]*\).*/\1/p'); [ -n "$v" ] && echo "$v $c"; done | awk '!vu[$1]++'; }
if [ -z "$1" ]; then echo "Versions publiées (la plus récente d'abord) :"; versions | awk '{print "  " $1 "  (" substr($2, 1, 7) ")"}'; exit 0; fi
v="${1#v}"
if git rev-parse -q --verify "refs/tags/v$v" >/dev/null; then ref="v$v"; else ref=$(versions | awk -v v="$v" '$1 == v { print $2; exit }'); fi
[ -n "$ref" ] || { echo "Version $v introuvable. Versions publiées :" >&2; versions | awk '{print "  " $1}' >&2; exit 1; }
git rm -rq --cached prod-v2 >/dev/null 2>&1 || true
rm -rf prod-v2
git checkout "$ref" -- prod-v2
echo "prod-v2/ = $(sed -n 's/.*const VERSION = "\([^"]*\)".*/\1/p' prod-v2/commun/socle.js) — à valider : git commit -m \"Retour de prod à $v\" && git push"
