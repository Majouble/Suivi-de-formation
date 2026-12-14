/* Suivi FPGC v2 — gestion des stages : domaines/preparation.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Onglet 2 — Préparation logistique                                       */
/* ---------------------------------------------------------------------- */

function renderPreparation(stage) {
  const admin = T('Administration_et_logistique').find((a) => a.Reference_de_stage === stage.id) || {};
  const niveauRowsList = niveauRows();
  const academieRowsList = academieRows().slice().sort((a, b) => a.Academie.localeCompare(b.Academie, 'fr'));
  const matchedNiveau = matchReferenceRow(niveauRowsList, stage.Niveau_du_stage, 'Niveau_du_stage');
  const matchedAcademie = matchReferenceRow(academieRowsList, stage.Academie_de_formation, 'Academie');
  const niveauInconnu = !!stage.Niveau_du_stage && !matchedNiveau;
  const academieInconnue = !!stage.Academie_de_formation && !matchedAcademie;
  const niveauOpts = `<option value="" ${!matchedNiveau ? 'selected' : ''}>${niveauInconnu ? '— Valeur non reconnue : « ' + escapeHtml(String(stage.Niveau_du_stage)) + ' » —' : '— Choisir —'}</option>`
    + niveauRowsList.map((r) => `<option value="${r.id}" ${matchedNiveau && matchedNiveau.id === r.id ? 'selected' : ''}>${escapeHtml(r.Niveau_du_stage)}</option>`).join('');
  const academieOpts = `<option value="" ${!matchedAcademie ? 'selected' : ''}>${academieInconnue ? '— Valeur non reconnue : « ' + escapeHtml(String(stage.Academie_de_formation)) + ' » —' : '— Choisir —'}</option>`
    + academieRowsList.map((r) => `<option value="${r.id}" ${matchedAcademie && matchedAcademie.id === r.id ? 'selected' : ''}>${escapeHtml(r.Academie)}</option>`).join('');
  const avertissement = (niveauInconnu || academieInconnue)
    ? `<p class="field-help" style="color:#c62828;">⚠ La valeur enregistrée pour ${niveauInconnu && academieInconnue ? 'la catégorie et l\'académie' : (niveauInconnu ? 'la catégorie' : 'l\'académie')} ne correspond à aucune entrée connue (probablement un stage importé depuis l'ancien format) — choisissez la bonne valeur ci-dessous avant d'enregistrer, sans quoi elle sera effacée.</p>`
    : '';

  return `
    <div class="card">
      <h3>Informations générales</h3>
      ${avertissement}
      <div class="grid-2">
        <div class="field"><label for="pIntitule">Intitulé</label><input type="text" id="pIntitule" value="${escapeHtml(stage.Intitule || '')}"></div>
        <div class="field"><label for="pNiveau">Catégorie / niveau</label><select id="pNiveau">${niveauOpts}</select></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="pAcademie">Académie de formation</label><select id="pAcademie">${academieOpts}</select></div>
        <div class="field"><label for="pLieu">Lieu</label><input type="text" id="pLieu" value="${escapeHtml(admin.Lieu || '')}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="pDebut">Date de début</label><input type="date" id="pDebut" value="${fromEpochToDateInput(stage.Date_de_debut_de_session)}"></div>
        <div class="field"><label for="pFin">Date de fin</label><input type="date" id="pFin" value="${fromEpochToDateInput(stage.Date_de_fin_de_session)}"></div>
      </div>
      <div class="grid-2">
        <div class="field"><label for="pEffectif">Effectif théorique</label><input type="number" id="pEffectif" min="1" step="1" value="${escapeHtml(stage.Effectif_theorique || '')}"></div>
        <div class="field" style="justify-content:flex-end;"><label style="display:flex; align-items:center; gap:8px; font-weight:400; text-transform:none; letter-spacing:0;"><input type="checkbox" id="pInternat" style="width:auto;" ${stage.Internat ? 'checked' : ''}> Internat</label></div>
      </div>
      <div class="field"><label for="pDescription">Description</label><textarea id="pDescription">${escapeHtml(stage.Description || '')}</textarea></div>
      <p class="field-help">La référence <span class="mono">${escapeHtml(stage.Reference_de_stage)}</span> est générée automatiquement et non modifiable.</p>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="pSave">Enregistrer les informations générales</button></div>
    </div>

    ${renderDiffusionV2(stage)}

    ${renderEtatLiens(stage)}

    <div class="card">
      <h3>Logistique &amp; coûts</h3>
      <div class="grid-3">
        <div class="field"><label for="pHeberges">Personnes hébergées</label><input type="number" id="pHeberges" min="0" value="${escapeHtml(admin.Nombre_de_personnes_hebergees ?? '')}"></div>
        <div class="field"><label for="pRestaures">Personnes restaurées</label><input type="number" id="pRestaures" min="0" value="${escapeHtml(admin.Nombre_de_personnes_restaurees ?? '')}"></div>
        <div class="field"></div>
      </div>
      <div class="grid-3">
        <div class="field"><label for="pCoutHeb">Coût hébergement (€)</label><input type="number" id="pCoutHeb" min="0" value="${escapeHtml(admin.Cout_hebergement ?? '')}"></div>
        <div class="field"><label for="pCoutRes">Coût restauration (€)</label><input type="number" id="pCoutRes" min="0" value="${escapeHtml(admin.Cout_restauration ?? '')}"></div>
        <div class="field"><label for="pCoutTra">Coût transport (€)</label><input type="number" id="pCoutTra" min="0" value="${escapeHtml(admin.Cout_transport ?? '')}"></div>
      </div>
      <div class="stat-tile" style="max-width: 220px;">
        <span class="stat-value">${euro(admin.Cout_total)}</span>
        <span class="stat-label">Coût total (calculé)</span>
      </div>
      <div class="actions-bar" style="margin-top:14px;"><button type="button" class="btn btn-primary" id="pSaveLogistique">Enregistrer la logistique</button></div>
    </div>
  `;
}

// v2 : département de formation (échelon départemental), formulaires utilisés et validité des liens du stage.
// Champs affichés seulement si la colonne existe (installation v2 faite).
function departementsDeLAcademie(academieId) {
  // référentiel des départements (v2) ; à défaut, liste « Departements » de l'académie dans le référentiel
  if (DEPARTEMENTS_V2.length) return DEPARTEMENTS_V2.filter((d) => d.Academie === academieId).map((d) => d.Nom).filter(Boolean);
  const ref = byId('Reference', academieId);
  if (!ref || !ref.Departements) return [];
  return String(ref.Departements).split(/[\n;,]+/).map((x) => x.replace(/^\s*[0-9AB]{2,3}\s*[-–]\s*/, '').trim()).filter(Boolean);
}
const jourVersSaisie = (v) => (v ? new Date(Number(v) * 1000).toISOString().slice(0, 10) : '');
const saisieVersJour = (v) => (v ? Date.parse(v + 'T00:00:00Z') / 1000 : null);
function renderDiffusionV2(stage) {
  const a = (c) => DocFPGC.aColonne('BD_Stages2', c);
  if (!a('Departement_de_formation') && !a('Formulaire_recrutement') && !a('Recrutement_jusqu_au')) return '';
  const deps = departementsDeLAcademie(stage.Academie_de_formation);
  const optionsForm = (genre, valeur) => '<option value="">Formulaire par défaut</option>' + FORMULAIRES_V2.filter((f) => f.Genre === genre && f.Publie)
    .map((f) => `<option value="${f.id}" ${f.id === valeur ? 'selected' : ''}>${escapeHtml(f.Nom || '')}</option>`).join('');
  return `
    <div class="card">
      <h3>Diffusion : département, formulaires, validité des liens</h3>
      <div class="grid-2">
        ${a('Departement_de_formation') ? `<div class="field"><label for="pDepartement">Département de formation</label><input type="text" id="pDepartement" list="pDepartements" value="${escapeHtml(stage.Departement_de_formation || '')}"><datalist id="pDepartements">${deps.map((d) => `<option value="${escapeHtml(d)}">`).join('')}</datalist><p class="field-help">Un compte départemental (DSDEN) voit les stages de ses départements.</p></div>` : '<div></div>'}
        <div></div>
      </div>
      <div class="grid-2">
        ${a('Formulaire_recrutement') ? `<div class="field"><label for="pFormRec">Formulaire de recrutement</label><select id="pFormRec">${optionsForm('Recrutement', stage.Formulaire_recrutement)}</select></div>` : '<div></div>'}
        ${a('Formulaire_enquete') ? `<div class="field"><label for="pFormEnq">Formulaire d'enquête</label><select id="pFormEnq">${optionsForm('Enquête', stage.Formulaire_enquete)}</select></div>` : '<div></div>'}
      </div>
      <div class="grid-2">
        ${a('Recrutement_jusqu_au') ? `<div class="field"><label for="pRecJusque">Recrutement ouvert jusqu'au</label><input type="date" id="pRecJusque" value="${jourVersSaisie(stage.Recrutement_jusqu_au)}"><p class="field-help">Vide : jusqu'au début du stage. Le lien se ferme aussi quand le stage est clôturé ou annulé.</p></div>` : '<div></div>'}
        ${a('Enquete_jusqu_au') ? `<div class="field"><label for="pEnqJusque">Enquête ouverte jusqu'au</label><input type="date" id="pEnqJusque" value="${jourVersSaisie(stage.Enquete_jusqu_au)}"><p class="field-help">Vide : ${escapeHtml(String(joursLiensApresStage()))} jour(s) après la fin du stage. Les liens personnels des stagiaires suivent la même durée.</p></div>` : '<div></div>'}
      </div>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="pSaveDiffusion">Enregistrer</button></div>
    </div>`;
}
function bindDiffusionV2(stage) {
  const bouton = document.getElementById('pSaveDiffusion');
  if (!bouton) return;
  bouton.addEventListener('click', async () => {
    const val = (id) => (document.getElementById(id) ? document.getElementById(id).value : undefined);
    const fields = {};
    if (val('pDepartement') !== undefined) fields.Departement_de_formation = val('pDepartement').trim() || null;
    if (val('pFormRec') !== undefined) fields.Formulaire_recrutement = Number(val('pFormRec')) || null;
    if (val('pFormEnq') !== undefined) fields.Formulaire_enquete = Number(val('pFormEnq')) || null;
    if (val('pRecJusque') !== undefined) fields.Recrutement_jusqu_au = saisieVersJour(val('pRecJusque'));
    if (val('pEnqJusque') !== undefined) fields.Enquete_jusqu_au = saisieVersJour(val('pEnqJusque'));
    try {
      await updateRecord('BD_Stages2', stage.id, fields);
      await chargerQuestionsFormulaires();
      showFlash('Diffusion enregistrée.', 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });
}

function bindPreparation(stage) {
  bindDiffusionV2(stage);
  bindEtatLiens(stage);
  document.getElementById('pSave').addEventListener('click', async () => {
    const fields = {
      Intitule: document.getElementById('pIntitule').value.trim(),
      Niveau_du_stage: Number(document.getElementById('pNiveau').value || 0) || null,
      Academie_de_formation: Number(document.getElementById('pAcademie').value || 0) || null,
      Date_de_debut_de_session: document.getElementById('pDebut').value ? toEpoch(document.getElementById('pDebut').value) : null,
      Date_de_fin_de_session: document.getElementById('pFin').value ? toEpoch(document.getElementById('pFin').value) : null,
      Effectif_theorique: numOrNull('pEffectif'),
      Internat: document.getElementById('pInternat').checked,
      Description: document.getElementById('pDescription').value.trim(),
    };
    try {
      await updateRecord('BD_Stages2', stage.id, fields);
      const lieu = document.getElementById('pLieu').value.trim();
      const admin = T('Administration_et_logistique').find((a) => a.Reference_de_stage === stage.id);
      if (admin) await updateRecord('Administration_et_logistique', admin.id, { Lieu: lieu });
      else await addRecord('Administration_et_logistique', { Reference_de_stage: stage.id, Lieu: lieu });
      showFlash('Informations générales enregistrées.', 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });

  document.getElementById('pSaveLogistique').addEventListener('click', async () => {
    const admin = T('Administration_et_logistique').find((a) => a.Reference_de_stage === stage.id);
    const fields = {
      Nombre_de_personnes_hebergees: numOrNull('pHeberges'),
      Nombre_de_personnes_restaurees: numOrNull('pRestaures'),
      Cout_hebergement: numOrNull('pCoutHeb'),
      Cout_restauration: numOrNull('pCoutRes'),
      Cout_transport: numOrNull('pCoutTra'),
    };
    try {
      if (admin) await updateRecord('Administration_et_logistique', admin.id, fields);
      else await addRecord('Administration_et_logistique', { Reference_de_stage: stage.id, ...fields });
      showFlash('Logistique enregistrée.', 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });
}
