#!/bin/sh
# Lance la suite des scénarios v2 (ou ceux donnés) et résume les erreurs de page. Non-régression : node verifier.js
# Prérequis : Node 18+, « npm install » dans ce dossier, Chromium (CHROMIUM=… ou npx playwright install chromium).
cd "$(dirname "$0")"
SUITE="admin-installation admin-acces admin-formulaires pages-publiques gestion-stages tableau-de-bord admin-pages indicateurs revue-securite revue-specifications"
[ $# -gt 0 ] && SUITE="$*"
mkdir -p sorties/journaux
echec=0
for t in $SUITE; do
  if timeout 300 node "$t.spec.js" > "sorties/journaux/$t.txt" 2>&1 && ! grep -q "PAGEERROR\|Error:" "sorties/journaux/$t.txt"; then
    echo "ok      $t"
  else
    echo "ÉCHEC   $t  (voir sorties/journaux/$t.txt)"; echec=1
  fi
done
exit $echec
