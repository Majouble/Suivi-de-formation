/* Suivi FPGC v2 — gestion des stages : domaines/parametres.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Paramètres — correspondance des tables Grist                            */
/* Onglet séparé (bouton "⚙ Tables" dans la barre du haut, toujours        */
/* accessible même si le chargement initial a échoué) permettant de faire  */
/* correspondre chaque nom logique utilisé par le code (TABLES ci-dessus)  */
/* au nom réel d'une table dans le document Grist effectivement ouvert —   */
/* sans toucher au code. Utile en particulier quand une table attendue     */
/* n'existe pas encore sous ce nom exact dans le document (ex. erreur      */
/* "no such table"), ou porte un nom différent d'un document à l'autre.    */
/* ---------------------------------------------------------------------- */

function renderParametres() {
  // v2 : la correspondance des tables se règle dans l'administration (onglet Installation, carte « Noms des tables »),
  // pour toutes les pages à la fois.
  return `<div class="card"><h2 class="card-title">Paramètres</h2><p class="card-sub">Les noms des tables du document se règlent désormais dans la page d'administration (onglet Installation, carte « Noms des tables »), pour toutes les pages à la fois. Les autres réglages (adresse du document, lien de décharge, validité des liens) sont dans l'onglet Configuration de l'administration.</p></div>`;
}

// Interroge directement grist.docApi.fetchTable pour chaque ligne (avec le nom saisi à l'écran,
// pas encore forcément enregistré) — indépendant du cache DB, pour pouvoir diagnostiquer une
// correspondance avant de l'enregistrer.
async function checkTableMapping() {
  await Promise.all(TABLES.map(async (t) => {
    const cell = document.querySelector(`[data-status-for="${CSS.escape(t)}"]`);
    const input = document.querySelector(`.pm-map-input[data-logical="${CSS.escape(t)}"]`);
    if (!cell) return;
    const target = (input && input.value.trim()) || t;
    cell.innerHTML = '<span class="empty-state">Vérification…</span>';
    try {
      const data = await DocFPGC.fetchTable(target);
      const n = data && data.id ? data.id.length : 0;
      cell.innerHTML = `<span style="color:#2e7d32;">✓ trouvée (${n} ligne${n === 1 ? '' : 's'})</span>`;
    } catch (err) {
      cell.innerHTML = `<span style="color:#c62828;">✗ ${escapeHtml(String((err && err.message) || err))}</span>`;
    }
  }));
}

function bindParametres() {
  /* v2 : rien à brancher (voir renderParametres) */
}
