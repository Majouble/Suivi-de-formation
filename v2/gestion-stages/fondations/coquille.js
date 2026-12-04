/* Suivi FPGC v2 — gestion des stages : fondations/coquille.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Coquille : flash, modales                                              */
/* ---------------------------------------------------------------------- */

let flashTimer = null;
function showFlash(msg, type, err) {
  if (err) console.error('[Gestion de stage FPGC]', msg, err);
  const el = document.getElementById('flash');
  el.innerHTML = '';
  const span = document.createElement('span');
  span.textContent = msg;
  el.appendChild(span);
  el.hidden = false;
  el.className = 'flash' + (type === 'error' ? ' error' : type === 'ok' ? ' ok' : '');
  clearTimeout(flashTimer);
  if (type === 'error') {
    // Errors stay until dismissed — auto-hiding a failure message hides the diagnosis too.
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn btn-small btn-secondary';
    closeBtn.style.marginLeft = '10px';
    closeBtn.textContent = 'Fermer';
    closeBtn.addEventListener('click', () => { el.hidden = true; });
    el.appendChild(closeBtn);
  } else {
    flashTimer = setTimeout(() => { el.hidden = true; }, 5000);
  }
}

function flashError(prefix, err) {
  showFlash(prefix + ' : ' + (err && err.message ? err.message : String(err)), 'error', err);
}

function escCloseModal(e) { if (e.key === 'Escape') closeModal(); }

function openModal(innerHtml) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-backdrop';
  wrap.id = 'modalBackdrop';
  wrap.innerHTML = `<div class="modal">${innerHtml}</div>`;
  document.body.appendChild(wrap);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
  document.addEventListener('keydown', escCloseModal);
  return wrap;
}

function closeModal() {
  const el = document.getElementById('modalBackdrop');
  if (el) el.remove();
  document.removeEventListener('keydown', escCloseModal);
  // Filet de sécurité générique : une bulle d'info stagiaire épinglée sur une étiquette de la
  // fenêtre contextuelle qu'on vient de fermer pointerait vers un élément détruit.
  hideStagiaireTooltip();
}

function openSettingsModal() {
  const rows = academieRows().slice().sort((a, b) => a.Academie.localeCompare(b.Academie, 'fr'));
  const options = rows.map((r) => `<option value="${r.id}" ${r.id === state.myAcademieId ? 'selected' : ''}>${escapeHtml(r.Academie)}</option>`).join('');
  const modal = openModal(`
    <h2>Mon académie</h2>
    <p class="section-sub">Pré-remplit automatiquement l'académie de formation à la création d'un nouveau stage.</p>
    <div class="field">
      <label for="settAcademie">Académie</label>
      <select id="settAcademie"><option value="">— Non définie —</option>${options}</select>
    </div>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="settCancel">Annuler</button>
      <button type="button" class="btn btn-primary" id="settSave">Enregistrer</button>
    </div>
  `);
  modal.querySelector('#settCancel').addEventListener('click', closeModal);
  modal.querySelector('#settSave').addEventListener('click', () => {
    const val = modal.querySelector('#settAcademie').value;
    state.myAcademieId = val ? Number(val) : null;
    grist.setOption('myAcademieId', state.myAcademieId);
    closeModal();
    showFlash('Académie enregistrée.', 'ok');
  });
}
