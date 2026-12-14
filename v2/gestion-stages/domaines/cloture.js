/* Suivi FPGC v2 — gestion des stages : domaines/cloture.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Onglet 6 — Clôture du stage (60e échange : trimmé à Bilan + Actions,    */
/* l'émargement et les résultats de l'enquête de satisfaction ont chacun   */
/* leur propre onglet désormais, voir renderEmargement/renderSatisfaction  */
/* ci-dessus)                                                              */
/* ---------------------------------------------------------------------- */

function renderCloture(stage) {
  const candidates = candidatesForStage(stage.id);
  const admin = T('Administration_et_logistique').find((a) => a.Reference_de_stage === stage.id) || {};
  const volumeH = volumeHoraireStage(stage);
  const tauxPresence = tauxDePresence(stage, candidates);
  const formes = candidates.filter((c) => c.Statut === 'Formé').length;
  const nonRetenus = candidates.filter((c) => c.Statut === 'Non retenu').length;
  const tauxReussite = (formes + nonRetenus) ? Math.round((100 * formes) / (formes + nonRetenus)) : null;

  const canClose = stage.Statut_du_stage !== 'Clôturé' && stage.Statut_du_stage !== 'Annulé';

  return `
    <div class="card">
      <h3>Bilan du stage</h3>
      <p class="section-sub">Synthèse agrégée depuis les autres onglets — pas de saisie ici.</p>
      <div class="grid-4">
        <div class="stat-tile"><span class="stat-value">${tauxPresence !== null ? tauxPresence + ' %' : '—'}</span><span class="stat-label">Taux de présence</span></div>
        <div class="stat-tile"><span class="stat-value">${euro(admin.Cout_total)}</span><span class="stat-label">Coût réel total</span></div>
        <div class="stat-tile"><span class="stat-value">${volumeH} h</span><span class="stat-label">Volume horaire d'un parcours (créneaux communs et d'un sous-groupe)</span></div>
        <div class="stat-tile"><span class="stat-value">${tauxReussite !== null ? tauxReussite + ' %' : '—'}</span><span class="stat-label">Taux de réussite (${formes}/${formes + nonRetenus} Formé)</span></div>
      </div>
    </div>

    <div class="card">
      <h3>Actions</h3>
      ${canClose ? '' : `<p class="section-sub">Statut actuel : <strong>${escapeHtml(stage.Statut_du_stage || '—')}</strong> — c'est pour cela que « Clôturer le stage » est grisé (un stage déjà clôturé ou annulé ne peut pas être re-clôturé). Utilisez « Rouvrir le stage » ci-dessous si c'est une erreur (ex. stage historique importé comme Clôturé par défaut).</p>`}
      <div class="actions-bar">
        <button type="button" class="btn btn-primary" id="btnCloturer" ${canClose ? '' : 'disabled'}>Clôturer le stage</button>
        ${canClose ? '' : '<button type="button" class="btn btn-secondary" id="btnRouvrir">Rouvrir le stage (repasser en Brouillon)</button>'}
        <button type="button" class="btn btn-secondary" id="btnDupliquer">Dupliquer ce stage</button>
        <button type="button" class="btn btn-danger" id="btnAnnuler" ${stage.Statut_du_stage === 'Annulé' ? 'disabled' : ''}>Annuler le stage</button>
      </div>
    </div>
  `;
}

function bindCloture(stage) {
  document.getElementById('btnCloturer').addEventListener('click', async () => {
    if (!window.confirm('Clôturer ce stage ? Il restera consultable.')) return;
    try { await updateRecord('BD_Stages2', stage.id, { Statut_du_stage: 'Clôturé' }); showFlash('Stage clôturé.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  });
  document.getElementById('btnAnnuler').addEventListener('click', async () => {
    if (!window.confirm('Annuler ce stage ?')) return;
    try { await updateRecord('BD_Stages2', stage.id, { Statut_du_stage: 'Annulé' }); showFlash('Stage annulé.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  });
  const btnRouvrir = document.getElementById('btnRouvrir');
  if (btnRouvrir) btnRouvrir.addEventListener('click', async () => {
    if (!window.confirm('Rouvrir ce stage (statut → Brouillon) ?')) return;
    try { await updateRecord('BD_Stages2', stage.id, { Statut_du_stage: 'Brouillon' }); showFlash('Stage rouvert.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  });
  document.getElementById('btnDupliquer').addEventListener('click', () => {
    openCreateStageModal();
    setTimeout(() => {
      const sel = document.getElementById('csModele');
      if (sel) { sel.value = String(stage.id); sel.dispatchEvent(new Event('change')); }
    }, 0);
  });
}
