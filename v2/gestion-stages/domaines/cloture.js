/* Suivi FPGC v2 — gestion des stages : domaines/cloture.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* Onglet 6 — Clôture du stage : bilan, actions sur le stage, effacement des réponses utiles au seul déroulement du
   stage. L'émargement et les résultats de l'enquête ont chacun leur onglet (emargement.js, enquete-resultats.js). */

/* Réponses utiles au seul déroulement du stage : questions du formulaire de recrutement cochées « Effacée après le
   stage » (naissance, téléphone, logistique du séjour, tailles). Une fois le stage clôturé ou annulé, l'organisation
   les efface : la candidature reste (statut, émargement, annuaire des formés), seules ces réponses sont vidées. */
function reponsesTemporaires(stage) {
  const questions = QUESTIONS_RECRUTEMENT.filter((q) => q.temporaire && q.colonneCible && hasColumn('Candidats_du_stage', q.colonneCible));
  const vide = (q) => (q.type === 'Case à cocher' ? false : ['Texte', 'TexteLong', 'Choix'].includes(q.type) ? '' : null);
  const remplie = (v) => v !== null && v !== undefined && v !== '' && v !== false;
  return {
    questions,
    champs: Object.fromEntries(questions.map((q) => [q.colonneCible, vide(q)])),
    concernees: candidatesForStage(stage.id).filter((c) => questions.some((q) => remplie(c[q.colonneCible]))),
  };
}

function carteReponsesTemporaires(stage) {
  const { questions, concernees } = reponsesTemporaires(stage);
  if (!questions.length) return '';
  const termine = stage.Statut_du_stage === 'Clôturé' || stage.Statut_du_stage === 'Annulé';
  const n = concernees.length;
  const etat = n ? `<strong>${n}</strong> candidature${n > 1 ? 's en contiennent' : ' en contient'} encore.` : 'Aucune candidature n\'en contient plus.';
  return `
    <div class="card">
      <h3>Réponses utiles au seul déroulement du stage</h3>
      <p class="section-sub">${escapeHtml(questions.map((q) => q.libelle).join(' ; '))}. Elles ne servent plus une fois le stage terminé : effacez-les après la clôture. La candidature, son statut, l'émargement et l'annuaire des formés sont conservés.</p>
      <p id="purgeEtat">${etat}</p>
      <div class="actions-bar">
        <button type="button" class="btn btn-secondary" id="btnPurger" ${termine && n ? '' : 'disabled'}>Effacer ces réponses</button>
      </div>
      ${termine ? '' : '<p class="field-help">Possible une fois le stage clôturé ou annulé.</p>'}
    </div>`;
}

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
    ${carteReponsesTemporaires(stage)}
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
  const btnPurger = document.getElementById('btnPurger');
  if (btnPurger) btnPurger.addEventListener('click', async () => {
    const { champs, concernees } = reponsesTemporaires(stage);
    const n = concernees.length;
    if (!window.confirm(`Effacer ces réponses dans ${n} candidature${n > 1 ? 's' : ''} ? Elles ne seront plus consultables.`)) return;
    try {
      await DocFPGC.applyUserActions(concernees.map((c) => ['UpdateRecord', physTable('Candidats_du_stage'), c.id, champs]));
      await loadTable('Candidats_du_stage');
      showFlash(`Réponses effacées dans ${n} candidature${n > 1 ? 's' : ''}.`, 'ok');
      render();
    } catch (err) { flashError('Effacement impossible', err); }
  });
  document.getElementById('btnDupliquer').addEventListener('click', () => {
    openCreateStageModal();
    setTimeout(() => {
      const sel = document.getElementById('csModele');
      if (sel) { sel.value = String(stage.id); sel.dispatchEvent(new Event('change')); }
    }, 0);
  });
}
