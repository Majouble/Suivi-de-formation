/* Suivi FPGC v2 — gestion des stages : domaines/creation-stage.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Création / duplication d'un stage                                      */
/* ---------------------------------------------------------------------- */

function openCreateStageModal() {
  const academieOpts = academieRows().slice().sort((a, b) => a.Academie.localeCompare(b.Academie, 'fr'))
    .map((r) => `<option value="${r.id}" ${state.myAcademieId === r.id ? 'selected' : ''}>${escapeHtml(r.Academie)}</option>`).join('');
  const niveauOpts = niveauRows().map((r) => `<option value="${r.id}">${escapeHtml(r.Niveau_du_stage)}</option>`).join('');
  // département : indispensable à un compte départemental (DSDEN), que les règles d'accès limitent à ses départements
  const avecDepartement = DocFPGC.aColonne('BD_Stages2', 'Departement_de_formation');
  const optionsDepartements = (academieId) => departementsDeLAcademie(academieId).map((d) => `<option value="${escapeHtml(d)}">`).join('');
  const modeleOpts = T('BD_Stages2').slice().sort((a, b) => (b.Date_de_debut_de_session || 0) - (a.Date_de_debut_de_session || 0))
    .map((s) => `<option value="${s.id}">${escapeHtml(s.Reference_de_stage)} — ${escapeHtml(s.Intitule || '')}</option>`).join('');

  const modal = openModal(`
    <h2>Créer un stage</h2>
    <div class="field">
      <label for="csModele">Reprendre comme modèle (facultatif)</label>
      <select id="csModele"><option value="">— Aucun modèle —</option>${modeleOpts}</select>
    </div>
    <div class="grid-2">
      <div class="field"><label for="csIntitule">Intitulé</label><input type="text" id="csIntitule"></div>
      <div class="field"><label for="csNiveau">Catégorie / niveau</label><select id="csNiveau"><option value="">—</option>${niveauOpts}</select></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="csAcademie">Académie de formation</label><select id="csAcademie"><option value="">—</option>${academieOpts}</select></div>
      <div class="field"><label for="csLieu">Lieu</label><input type="text" id="csLieu"></div>
    </div>
    ${avecDepartement ? `<div class="field"><label for="csDepartement">Département de formation</label><input type="text" id="csDepartement" list="csDepartements"><datalist id="csDepartements">${optionsDepartements(state.myAcademieId)}</datalist><p class="field-help">Obligatoire pour un compte départemental (DSDEN) : il ne peut créer et voir que les stages de ses départements.</p></div>` : ''}
    <div class="grid-2">
      <div class="field"><label for="csDebut">Date de début</label><input type="date" id="csDebut"></div>
      <div class="field"><label for="csFin">Date de fin</label><input type="date" id="csFin"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="csEffectif">Effectif théorique</label><input type="number" id="csEffectif" min="1" step="1"></div>
      <div class="field" style="justify-content:flex-end;"><label style="display:flex; align-items:center; gap:8px; font-weight:400; text-transform:none; letter-spacing:0;"><input type="checkbox" id="csInternat" style="width:auto;"> Internat</label></div>
    </div>
    <div class="field"><label for="csDescription">Description</label><textarea id="csDescription" placeholder="Description libre du stage."></textarea></div>
    <p class="field-help">La référence sera générée automatiquement (académie + date de début + catégorie) et ne sera pas modifiable.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="csCancel">Annuler</button>
      <button type="button" class="btn btn-primary" id="csSubmit">Créer le stage</button>
    </div>
  `);

  modal.querySelector('#csModele').addEventListener('change', () => {
    const modeleId = Number(modal.querySelector('#csModele').value || 0);
    if (!modeleId) return;
    const src = byId('BD_Stages2', modeleId);
    if (!src) return;
    modal.querySelector('#csIntitule').value = src.Intitule || '';
    // Le modèle repris peut lui-même être un stage importé depuis l'ancien format (texte libre
    // plutôt qu'id de référence) — voir matchReferenceRow ci-dessus pour la même situation dans
    // l'onglet Préparation. On résout vers l'id de référence dans les deux cas, et on prévient
    // l'utilisateur si l'une des deux valeurs ne correspond à rien de connu.
    const matchedNiveauModele = matchReferenceRow(niveauRows(), src.Niveau_du_stage, 'Niveau_du_stage');
    const matchedAcademieModele = matchReferenceRow(academieRows(), src.Academie_de_formation, 'Academie');
    modal.querySelector('#csNiveau').value = matchedNiveauModele ? String(matchedNiveauModele.id) : '';
    modal.querySelector('#csAcademie').value = matchedAcademieModele ? String(matchedAcademieModele.id) : '';
    const modeleWarnings = [];
    if (src.Niveau_du_stage && !matchedNiveauModele) modeleWarnings.push(`catégorie (« ${src.Niveau_du_stage} »)`);
    if (src.Academie_de_formation && !matchedAcademieModele) modeleWarnings.push(`académie (« ${src.Academie_de_formation} »)`);
    if (modeleWarnings.length) showFlash(`Valeur(s) du modèle non reconnue(s) — ${modeleWarnings.join(', ')} — à choisir manuellement ci-dessus.`, 'error');
    modal.querySelector('#csEffectif').value = src.Effectif_theorique || '';
    modal.querySelector('#csDescription').value = src.Description || '';
    modal.querySelector('#csInternat').checked = !!src.Internat;
    const admin = T('Administration_et_logistique').find((a) => a.Reference_de_stage === modeleId);
    modal.querySelector('#csLieu').value = admin ? (admin.Lieu || '') : '';
    if (avecDepartement) {
      modal.querySelector('#csDepartement').value = src.Departement_de_formation || '';
      listeDepartements.innerHTML = optionsDepartements(matchedAcademieModele ? matchedAcademieModele.id : 0);
    }
  });
  const listeDepartements = modal.querySelector('#csDepartements');
  if (listeDepartements) modal.querySelector('#csAcademie').addEventListener('change', (e) => { listeDepartements.innerHTML = optionsDepartements(Number(e.target.value || 0)); });
  modal.querySelector('#csCancel').addEventListener('click', closeModal);
  modal.querySelector('#csSubmit').addEventListener('click', async () => {
    const intitule = modal.querySelector('#csIntitule').value.trim();
    const niveauId = Number(modal.querySelector('#csNiveau').value || 0);
    const academieId = Number(modal.querySelector('#csAcademie').value || 0);
    const lieu = modal.querySelector('#csLieu').value.trim();
    const debut = modal.querySelector('#csDebut').value;
    const fin = modal.querySelector('#csFin').value;
    const effectif = Number(modal.querySelector('#csEffectif').value || 0);
    const description = modal.querySelector('#csDescription').value.trim();
    const internat = modal.querySelector('#csInternat').checked;
    const modeleId = Number(modal.querySelector('#csModele').value || 0);
    const departement = avecDepartement ? modal.querySelector('#csDepartement').value.trim() : '';

    if (!intitule || !niveauId || !academieId || !debut || !fin) {
      showFlash('Merci de renseigner au minimum intitulé, niveau, académie et dates.', 'error');
      return;
    }
    const debutEpoch = toEpoch(debut);
    const finEpoch = toEpoch(fin);
    if (finEpoch < debutEpoch) { showFlash('La date de fin doit être postérieure à la date de début.', 'error'); return; }

    const academie = refRow(academieId);
    const niveau = refRow(niveauId);
    const reference = generateReference(academie.Code_academique, debutEpoch, niveau.Niveau_du_stage);

    const submitBtn = modal.querySelector('#csSubmit');
    submitBtn.disabled = true;
    try {
      const newId = await addRecord('BD_Stages2', {
        Reference_de_stage: reference,
        Intitule: intitule,
        Niveau_du_stage: niveauId,
        Academie_de_formation: academieId,
        ...(avecDepartement ? { Departement_de_formation: departement || null } : {}),
        Date_de_debut_de_session: debutEpoch,
        Date_de_fin_de_session: finEpoch,
        Effectif_theorique: effectif || null,
        Description: description,
        Statut_du_stage: 'Brouillon',
        Internat: internat,
        Stage_modele_source: modeleId || null,
      });
      await addRecord('Administration_et_logistique', { Reference_de_stage: newId, Lieu: lieu });
      closeModal();
      showFlash('Stage créé : ' + reference, 'ok');
      openStage(newId);
    } catch (err) {
      // création refusée par les règles d'accès : le plus souvent un compte départemental sans département de formation
      const refus = DocFPGC.refuseeParLesRegles(err) && avecDepartement && !departement;
      flashError(refus ? 'Création refusée : indiquez le département de formation (compte départemental)' : 'Erreur à la création du stage', err);
      submitBtn.disabled = false;
    }
  });
}
