/* Suivi FPGC v2 — gestion des stages : domaines/espace-stage.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Espace de travail d'un stage — coquille à 6 onglets                    */
/* ---------------------------------------------------------------------- */

const STAGE_TAB_RENDERERS = {
  stagiaires: { render: renderStagiaires, bind: bindStagiaires, label: '1 · Stagiaires' },
  preparation: { render: renderPreparation, bind: bindPreparation, label: '2 · Préparation logistique' },
  ingenierie: { render: renderIngenierie, bind: bindIngenierie, label: '3 · Ingénierie pédagogique' },
  emargement: { render: renderEmargement, bind: bindEmargement, label: '4 · Émargement & formation' },
  satisfaction: { render: renderSatisfaction, bind: bindSatisfaction, label: '5 · Enquête de satisfaction' },
  cloture: { render: renderCloture, bind: bindCloture, label: '6 · Clôture du stage' },
};

function renderStageWorkspace() {
  const stage = byId('BD_Stages2', state.stageId);
  if (!stage) { state.route = 'accueil'; return renderAccueil(); }
  // matchReferenceRow (voir renderPreparation) : accepte aussi bien l'id de référence que le texte
  // libre historique, pour ne jamais afficher "—" à tort sur un stage importé de l'ancien format.
  const academie = matchReferenceRow(academieRows(), stage.Academie_de_formation, 'Academie');
  const niveau = matchReferenceRow(niveauRows(), stage.Niveau_du_stage, 'Niveau_du_stage');
  const badgeClass = STATUT_BADGE_STAGE[stage.Statut_du_stage] || 'badge-brouillon';

  const tabKeys = Object.keys(STAGE_TAB_RENDERERS);
  const tabsHtml = tabKeys.map((key) => {
    const def = STAGE_TAB_RENDERERS[key];
    const active = state.stageTab === key;
    return `<button type="button" role="tab" id="tab-${key}" aria-selected="${active}" aria-controls="tabpanel-stage" tabindex="${active ? '0' : '-1'}" class="tab ${active ? 'active' : ''}" data-stage-tab="${key}">${def.label}</button>`;
  }).join('');

  const bodyHtml = STAGE_TAB_RENDERERS[state.stageTab].render(stage);

  return `
    <div class="stage-header">
      <div>
        <h2>${escapeHtml(stage.Intitule || '(sans intitulé)')} <span class="badge ${badgeClass}">${escapeHtml(stage.Statut_du_stage || 'Brouillon')}</span></h2>
        <p class="stage-ref mono">${escapeHtml(stage.Reference_de_stage)} · ${escapeHtml(academie ? academie.Academie : '—')} · ${escapeHtml(niveau ? niveau.Niveau_du_stage : '—')}</p>
      </div>
    </div>
    <div class="tabs" role="tablist" aria-label="Onglets du stage">${tabsHtml}</div>
    <div id="tabpanel-stage" role="tabpanel" aria-labelledby="tab-${state.stageTab}" tabindex="0">${bodyHtml}</div>
  `;
}

// Navigation clavier des onglets (FR-015) : flèches gauche/droite pour passer à l'onglet précédent/
// suivant (avec repli circulaire), Origine/Fin pour aller directement au premier/dernier — motif
// ARIA APG "tabs" standard (tabindex tournant : seul l'onglet actif reste dans l'ordre de tabulation,
// les flèches déplacent le focus ET activent l'onglet, cf. tabIndex posé dans renderStageWorkspace).
function bindStageWorkspace() {
  const stage = byId('BD_Stages2', state.stageId);
  const tabKeys = Object.keys(STAGE_TAB_RENDERERS);
  document.querySelectorAll('[data-stage-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      state.stageTab = el.getAttribute('data-stage-tab');
      render();
    });
    el.addEventListener('keydown', (e) => {
      const idx = tabKeys.indexOf(state.stageTab);
      let nextIdx = null;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabKeys.length;
      else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabKeys.length) % tabKeys.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = tabKeys.length - 1;
      if (nextIdx === null) return;
      e.preventDefault();
      state.stageTab = tabKeys[nextIdx];
      render();
      const newTabEl = document.querySelector(`[data-stage-tab="${state.stageTab}"]`);
      if (newTabEl) newTabEl.focus();
    });
  });
  if (stage) STAGE_TAB_RENDERERS[state.stageTab].bind(stage);
}
