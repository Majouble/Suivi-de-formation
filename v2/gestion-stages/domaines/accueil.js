/* Suivi FPGC v2 — gestion des stages : domaines/accueil.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Accueil                                                                 */
/* ---------------------------------------------------------------------- */

function stagesInMonth(y, m) {
  const start = Date.UTC(y, m, 1, 0, 0, 0) / 1000;
  const end = Date.UTC(y, m + 1, 1, 0, 0, 0) / 1000;
  return T('BD_Stages2').filter((s) => s.Date_de_debut_de_session && s.Date_de_fin_de_session
    && s.Date_de_debut_de_session < end && s.Date_de_fin_de_session >= start);
}

function renderCalendar(y, m, stagesMonth) {
  const startWeekday = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  let cells = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((l) => `<div class="cal-daylabel">${l}</div>`).join('');
  for (let i = 0; i < startWeekday; i++) cells += '<div class="cal-cell out"></div>';
  for (let d = 1; d <= daysInMonth; d++) {
    const dayStart = Date.UTC(y, m, d, 0, 0, 0) / 1000;
    const dayEnd = Date.UTC(y, m, d, 23, 59, 59) / 1000;
    const dayStages = stagesMonth.filter((s) => s.Date_de_debut_de_session <= dayEnd && s.Date_de_fin_de_session >= dayStart);
    const chips = dayStages.slice(0, 3).map((s) => {
      const cls = STATUT_BADGE_STAGE[s.Statut_du_stage] || 'badge-brouillon';
      return `<span class="badge cal-chip ${cls}" data-open-stage="${s.id}" title="${escapeHtml(s.Intitule || s.Reference_de_stage)}">${escapeHtml(s.Intitule || s.Reference_de_stage || 'Stage')}</span>`;
    }).join('');
    const more = dayStages.length > 3 ? `<span class="muted" style="font-size:10px;">+${dayStages.length - 3}</span>` : '';
    cells += `<div class="cal-cell"><span class="cal-daynum">${d}</span>${chips}${more}</div>`;
  }
  return `<div class="calendar">${cells}</div>`;
}

function renderAccueil() {
  const y = state.monthCursor.getFullYear();
  const m = state.monthCursor.getMonth();
  const monthLabel = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(state.monthCursor);
  const calendarHtml = renderCalendar(y, m, stagesInMonth(y, m));

  let stages = T('BD_Stages2').slice();
  if (state.filterAcademie) stages = stages.filter((s) => String(s.Academie_de_formation) === state.filterAcademie);
  stages.sort((a, b) => (b.Date_de_debut_de_session || 0) - (a.Date_de_debut_de_session || 0));

  const academieOptions = academieRows().slice().sort((a, b) => a.Academie.localeCompare(b.Academie, 'fr'))
    .map((r) => `<option value="${r.id}" ${state.filterAcademie === String(r.id) ? 'selected' : ''}>${escapeHtml(r.Academie)}</option>`).join('');

  const rowsHtml = stages.length ? stages.map((s) => {
    const academie = stageAcademieRow(s);
    const niveau = stageNiveauRow(s);
    const badgeClass = STATUT_BADGE_STAGE[s.Statut_du_stage] || 'badge-brouillon';
    return `<tr class="clickable" data-open-stage="${s.id}">
      <td class="mono">${escapeHtml(s.Reference_de_stage || '—')}</td>
      <td>${escapeHtml(s.Intitule || '(sans intitulé)')}</td>
      <td>${escapeHtml(academie ? academie.Academie : '—')}</td>
      <td>${escapeHtml(niveau ? niveau.Niveau_du_stage : '—')}</td>
      <td>${fmtDateFr(s.Date_de_debut_de_session)} → ${fmtDateFr(s.Date_de_fin_de_session)}</td>
      <td><span class="badge ${badgeClass}">${escapeHtml(s.Statut_du_stage || 'Brouillon')}</span></td>
    </tr>`;
  }).join('') : '<tr><td colspan="6" class="empty-state">Aucun stage pour ce filtre.</td></tr>';

  return `
    <div class="stage-header">
      <div>
        <p class="section-title">Accueil</p>
        <p class="section-sub">Calendrier et liste des stages.</p>
      </div>
      <button type="button" class="btn btn-primary" id="btnCreateStage">+ Créer un stage</button>
    </div>
    <div class="card">
      <div class="cal-nav">
        <button type="button" class="btn btn-small btn-secondary" id="calPrev">←</button>
        <strong style="text-transform:capitalize">${monthLabel}</strong>
        <button type="button" class="btn btn-small btn-secondary" id="calNext">→</button>
      </div>
      ${calendarHtml}
    </div>
    <div class="card">
      <div class="row-inline" style="justify-content: space-between; margin-bottom: 10px;">
        <h3 style="margin:0;">Liste des stages</h3>
        <div class="field" style="margin:0; min-width: 220px;">
          <select id="filterAcademie"><option value="">Toutes les académies</option>${academieOptions}</select>
        </div>
      </div>
      <table class="data-table">
        <thead><tr><th>Référence</th><th>Intitulé</th><th>Académie</th><th>Niveau</th><th>Dates</th><th>Statut</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function bindAccueil() {
  document.getElementById('btnCreateStage').addEventListener('click', () => openCreateStageModal());
  document.getElementById('calPrev').addEventListener('click', () => { state.monthCursor = new Date(state.monthCursor.getFullYear(), state.monthCursor.getMonth() - 1, 1); render(); });
  document.getElementById('calNext').addEventListener('click', () => { state.monthCursor = new Date(state.monthCursor.getFullYear(), state.monthCursor.getMonth() + 1, 1); render(); });
  document.getElementById('filterAcademie').addEventListener('change', (e) => { state.filterAcademie = e.target.value; render(); });
  document.querySelectorAll('[data-open-stage]').forEach((el) => el.addEventListener('click', (e) => {
    e.stopPropagation();
    openStage(Number(el.getAttribute('data-open-stage')));
  }));
}

function openStage(id) { state.route = 'stage'; state.stageId = id; state.stageTab = 'stagiaires'; render(); }
