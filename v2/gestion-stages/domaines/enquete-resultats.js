/* Suivi FPGC v2 — gestion des stages : domaines/enquete-resultats.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Onglet 5 — Enquête de satisfaction (60e échange) : résultats en haut    */
/* (déplacés depuis l'ancien onglet Clôture), paramétrage en bas (déplacé  */
/* depuis l'ancien onglet Stagiaires) — voir renderConfigSatisfaction/      */
/* bindConfigSatisfaction plus haut, inchangées.                          */
/* ---------------------------------------------------------------------- */

function renderSatisfaction(stage) {
  const enquetes = T('Enquete_de_satisfaction').filter((e) => e.Stage === stage.id);
  // moyenne des notes données (1 à 5) : une question facultative laissée vide (0 ou vide dans Grist) ne compte pas
  const avg = (field) => {
    const vals = enquetes.map((e) => Number(e[field])).filter((v) => v >= 1 && v <= 5);
    return vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '—';
  };
  // 29e échange — détail par module (Satisfaction_modules) : rattaché à Enquete_de_satisfaction,
  // pas directement au stage, d'où le passage par l'ensemble des ids d'enquête de ce stage.
  const enqueteIds = new Set(enquetes.map((e) => e.id));
  const reponsesModules = T('Satisfaction_modules').filter((r) => enqueteIds.has(r.Enquete));
  const modulesSatisfaction = new Map();
  reponsesModules.forEach((r) => {
    if (!modulesSatisfaction.has(r.Titre_module)) modulesSatisfaction.set(r.Titre_module, {});
    const bucket = modulesSatisfaction.get(r.Titre_module);
    bucket[r.Reponse] = (bucket[r.Reponse] || 0) + 1;
  });

  return `
    <div class="card">
      <h3>Résultats de l'enquête de satisfaction</h3>
      <p class="section-sub">${enquetes.length} réponse(s) reçue(s), anonymes.</p>
      <div class="grid-4">
        <div class="stat-tile"><span class="stat-value">${avg('Note_globale')}</span><span class="stat-label">Note globale /5</span></div>
        <div class="stat-tile"><span class="stat-value">${avg('Note_intervenants')}</span><span class="stat-label">Intervenants /5</span></div>
        <div class="stat-tile"><span class="stat-value">${avg('Note_contenu')}</span><span class="stat-label">Contenu /5</span></div>
        <div class="stat-tile"><span class="stat-value">${avg('Note_logistique')}</span><span class="stat-label">Logistique /5</span></div>
      </div>
      ${modulesSatisfaction.size ? `
        <p class="section-sub" style="margin-top:16px;"><strong>Évaluation individuelle des modules</strong></p>
        <div class="table-scroll"><table class="data-table">
          <thead><tr><th>Module</th>${ECHELLE_MODULE.map((o) => `<th>${escapeHtml(o)}</th>`).join('')}<th>Réponses</th></tr></thead>
          <tbody>${[...modulesSatisfaction.entries()].map(([titre, bucket]) => {
            const total = ECHELLE_MODULE.reduce((s, o) => s + (bucket[o] || 0), 0);
            return `<tr><td>${escapeHtml(titre)}</td>${ECHELLE_MODULE.map((o) => `<td>${bucket[o] || 0}</td>`).join('')}<td>${total}</td></tr>`;
          }).join('')}</tbody>
        </table></div>` : ''}
    </div>
    ${renderConfigSatisfaction(stage)}
  `;
}

function bindSatisfaction(stage) {
  bindConfigSatisfaction(stage);
}
