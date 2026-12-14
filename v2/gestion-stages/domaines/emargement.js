/* Suivi FPGC v2 — gestion des stages : domaines/emargement.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Grille d'émargement — fonctions partagées, utilisées par l'onglet 4     */
/* (Émargement & formation, voir plus bas) et par espace-stagiaire.js       */
/* (lecture/écriture des lignes déjà créées ici, jamais de création côté   */
/* stagiaire — voir la note d'architecture dans espace-stagiaire.js).       */
/* ---------------------------------------------------------------------- */

function emargementForStage(stageId) { return T('Emargement_du_stage').filter((e) => e.Stage === stageId); }

function emargementRow(stageId, candidatId, jourEpoch, demi) {
  return T('Emargement_du_stage').find((e) => e.Stage === stageId && e.Candidat === candidatId && e.Jour === jourEpoch && e.Demi_journee === demi) || null;
}

async function toggleEmargement(stage, candidatId, jourEpoch, demi, present) {
  const existing = emargementRow(stage.id, candidatId, jourEpoch, demi);
  try {
    if (existing) await updateRecord('Emargement_du_stage', existing.id, { Present: present });
    else await addRecord('Emargement_du_stage', { Stage: stage.id, Candidat: candidatId, Jour: jourEpoch, Demi_journee: demi, Present: present });
  } catch (err) { flashError('Erreur émargement', err); }
}

// Taux de présence global du stage = part des demi-journées (candidat validé × jour × Matin/AM)
// effectivement pointées "Présent" parmi celles renseignées dans Emargement_du_stage.
function tauxDePresence(stage, candidates) {
  const rows = emargementForStage(stage.id);
  if (!rows.length) return null;
  const present = rows.filter((r) => r.Present).length;
  return Math.round((100 * present) / rows.length);
}

function renderEmargementCard(stage, candidates) {
  const days = computeStageDays(stage);
  const stagiaires = candidates.filter((c) => c.Statut === 'Stagiaire' || c.Statut === 'Formé').slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr'));
  if (!days.length) {
    return `<div class="card"><h3>Émargement</h3><p class="empty-state">Renseignez les dates de début et de fin du stage (onglet Préparation logistique) pour faire apparaître la grille d'émargement.</p></div>`;
  }
  if (!stagiaires.length) {
    return `<div class="card"><h3>Émargement</h3><p class="empty-state">Aucun stagiaire validé (statut Stagiaire ou Formé) pour ce stage.</p></div>`;
  }
  const headDays = days.map((d) => `<th colspan="2" style="text-align:center;">${fmtDateFr(d)}</th>`).join('');
  const headDemis = days.map(() => DEMI_JOURNEES.map((demi) => `<th style="font-weight:400; font-size:0.85em;">${demi === 'Matin' ? 'Matin' : 'A.M.'}</th>`).join('')).join('');
  const rows = stagiaires.map((c) => {
    const cells = days.map((d) => DEMI_JOURNEES.map((demi) => {
      const row = emargementRow(stage.id, c.id, d, demi);
      const checked = row && row.Present ? 'checked' : '';
      return `<td style="text-align:center;"><input type="checkbox" class="emarg-check" data-cand-id="${c.id}" data-jour="${d}" data-demi="${demi}" ${checked}></td>`;
    }).join('')).join('');
    return `<tr><td>${escapeHtml(c.Nom || '')} ${escapeHtml(c.Prenom || '')}</td>${cells}</tr>`;
  }).join('');
  const footCells = days.map((d) => DEMI_JOURNEES.map((demi) => {
    const allChecked = stagiaires.every((c) => { const row = emargementRow(stage.id, c.id, d, demi); return row && row.Present; });
    return `<td style="text-align:center;"><input type="checkbox" class="emarg-check-all" data-jour="${d}" data-demi="${demi}" ${allChecked ? 'checked' : ''}></td>`;
  }).join('')).join('');
  return `
    <div class="card">
      <h3>Émargement</h3>
      <p class="section-sub">Émargement matin / après-midi pour chaque jour de stage — coché à la clôture du stage. Utilisez la ligne « Tout émarger » pour cocher une colonne entière d'un coup.</p>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th></th>${headDays}</tr><tr><th>Stagiaire</th>${headDemis}</tr></thead>
          <tbody>${rows}</tbody>
          <tfoot><tr><td class="muted" style="font-size:11px;">Tout émarger</td>${footCells}</tr></tfoot>
        </table>
      </div>
    </div>
  `;
}

function bindEmargementCard(stage) {
  document.querySelectorAll('.emarg-check-all').forEach((el) => el.addEventListener('change', async (e) => {
    const jour = Number(e.target.getAttribute('data-jour'));
    const demi = e.target.getAttribute('data-demi');
    const present = e.target.checked;
    const stagiaires = candidatesForStage(stage.id).filter((c) => c.Statut === 'Stagiaire' || c.Statut === 'Formé');
    const actions = stagiaires.map((c) => {
      const existing = emargementRow(stage.id, c.id, jour, demi);
      return existing
        ? ['UpdateRecord', physTable('Emargement_du_stage'), existing.id, { Present: present }]
        : ['AddRecord', physTable('Emargement_du_stage'), null, { Stage: stage.id, Candidat: c.id, Jour: jour, Demi_journee: demi, Present: present }];
    });
    try {
      if (actions.length) { await DocFPGC.applyUserActions(actions); await loadTable('Emargement_du_stage'); }
      render();
    } catch (err) { flashError('Erreur émargement groupé', err); }
  }));
  document.querySelectorAll('.emarg-check').forEach((el) => el.addEventListener('change', async (e) => {
    const candId = Number(e.target.getAttribute('data-cand-id'));
    const jour = Number(e.target.getAttribute('data-jour'));
    const demi = e.target.getAttribute('data-demi');
    await toggleEmargement(stage, candId, jour, demi, e.target.checked);
    render();
  }));
}

/* ---------------------------------------------------------------------- */
/* Onglet 4 — Émargement & formation (60e échange)                         */
/* Grille d'émargement (inchangée, voir renderEmargementCard/bindEmargementCard */
/* ci-dessus) + assiduité par stagiaire (statut manuel ET suggestion       */
/* automatique, cf. décision utilisateur "les deux options") + inscription  */
/* groupée des formés à l'annuaire + génération des attestations.          */
/* ---------------------------------------------------------------------- */

// Seuil par défaut (%) au-delà duquel un stagiaire est suggéré au statut "Formé". Choix de
// conception assumé (non demandé explicitement par l'utilisateur) : à ajuster ici si besoin, le
// widget n'expose pas encore de réglage pour cette valeur.
const SEUIL_ASSIDUITE_FORME = 80;

// Taux de présence d'UN candidat sur L'ENSEMBLE des créneaux possibles du stage (contrairement à
// tauxDePresence ci-dessus, qui ne compte que les lignes Emargement_du_stage déjà créées, pour le
// bilan global) : un créneau jamais coché compte ici comme une absence, pas comme une donnée
// manquante — nécessaire pour qu'un stagiaire dont le staff n'a "rien coché du tout" ne soit
// jamais suggéré à 100 % de présence par défaut.
function presenceRateForCandidat(stage, candidatId) {
  const days = computeStageDays(stage);
  const totalSlots = days.length * DEMI_JOURNEES.length;
  if (!totalSlots) return null;
  let present = 0;
  days.forEach((d) => DEMI_JOURNEES.forEach((demi) => {
    const row = emargementRow(stage.id, candidatId, d, demi);
    if (row && row.Present) present++;
  }));
  return Math.round((100 * present) / totalSlots);
}

function renderEmargement(stage) {
  const candidates = candidatesForStage(stage.id);
  const days = computeStageDays(stage);
  const formables = candidates.filter((c) => c.Statut === 'Stagiaire' || c.Statut === 'Formé')
    .slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr'));
  const formes = candidates.filter((c) => c.Statut === 'Formé');
  const sansGroupe = sansSousGroupeAvecPlanningParGroupe(stage, formes);
  const statutOptions = ['Stagiaire', 'Formé', 'Non retenu'];

  const assiduiteRows = formables.length ? formables.map((c) => {
    const taux = days.length ? presenceRateForCandidat(stage, c.id) : null;
    const suggestion = taux !== null && taux >= SEUIL_ASSIDUITE_FORME && c.Statut !== 'Formé';
    const opts = statutOptions.map((s) => `<option value="${s}" ${c.Statut === s ? 'selected' : ''}>${s}</option>`).join('');
    return `<tr>
      <td>${escapeHtml(c.Nom || '')} ${escapeHtml(c.Prenom || '')}</td>
      <td>${taux !== null ? taux + ' %' : '—'}</td>
      <td>${suggestion ? '<span class="badge badge-forme">Formé suggéré</span>' : ''}</td>
      <td><select class="ass-statut" data-cand-id="${c.id}">${opts}</select></td>
    </tr>`;
  }).join('') : '<tr><td colspan="4" class="empty-state">Aucun stagiaire validé pour ce stage.</td></tr>';

  return `
    ${renderEmargementCard(stage, candidates)}

    <div class="card">
      <h3>Assiduité et statut de formation</h3>
      <p class="section-sub">Taux calculé sur l'ensemble des créneaux du stage (${days.length} jour(s) × 2 demi-journées) — un créneau non coché dans la grille d'émargement ci-dessus compte comme une absence. Seuil de suggestion : ${SEUIL_ASSIDUITE_FORME} % de présence.</p>
      <table class="data-table">
        <thead><tr><th>Stagiaire</th><th>Taux de présence</th><th></th><th>Statut</th></tr></thead>
        <tbody>${assiduiteRows}</tbody>
      </table>
      <div class="actions-bar" style="margin-top:14px;">
        <button type="button" class="btn btn-primary" id="btnAppliquerSuggestions">Appliquer les suggestions (Stagiaire → Formé)</button>
      </div>
      <p class="field-help">Le statut peut aussi être changé manuellement ci-dessus, dans les deux sens. « Appliquer les suggestions » ne fait que passer au statut Formé les stagiaires atteignant le seuil — il ne repasse jamais automatiquement quelqu'un en Non retenu : une baisse d'assiduité reste toujours une décision manuelle.</p>
    </div>

    <div class="card">
      <h3>Inscription à l'annuaire</h3>
      <p class="section-sub">${formes.length} stagiaire(s) au statut Formé pour ce stage.</p>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="btnInscrireAnnuaire" ${formes.length ? '' : 'disabled'}>Inscrire tous les formés à l'annuaire</button></div>
      <p class="field-help">Recherche automatique d'une fiche existante (par email, sinon nom + prénom) pour chaque stagiaire Formé : fusionne l'historique si une fiche est trouvée, en crée une nouvelle sinon — en une seule confirmation, sans demande ligne par ligne.</p>
    </div>

    <div class="card">
      <h3>Attestations de formation</h3>
      <p class="section-sub">Génère une page imprimable par stagiaire Formé, à enregistrer en PDF depuis la fenêtre d'impression du navigateur. Volume horaire : créneaux communs du planning et créneaux du sous-groupe du stagiaire.</p>
      ${sansGroupe.length ? `<p class="field-help" style="color:var(--warn);">${sansGroupe.length} stagiaire(s) formé(s) sans sous-groupe alors que le planning en prévoit : leur volume horaire ne compte que les créneaux communs. Affectez-les à leur sous-groupe (onglet « Ingénierie pédagogique ») avant d'imprimer.</p>` : ''}
      <table class="data-table">
        <thead><tr><th>Stagiaire</th><th>Volume horaire</th><th>Action</th></tr></thead>
        <tbody>${formes.length ? formes.slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr')).map((c) => `<tr><td>${escapeHtml(c.Nom || '')} ${escapeHtml(c.Prenom || '')}</td><td>${escapeHtml(volumeHoraireStagiaire(stage, c))} h</td><td><button type="button" class="btn btn-small btn-secondary attest-one" data-cand-id="${c.id}">Générer l'attestation</button></td></tr>`).join('') : '<tr><td colspan="3" class="empty-state">Aucun stagiaire Formé pour l\'instant.</td></tr>'}</tbody>
      </table>
      <div class="actions-bar" style="margin-top:14px;"><button type="button" class="btn btn-primary" id="btnAttestationsToutes" ${formes.length ? '' : 'disabled'}>Générer toutes les attestations</button></div>
    </div>
  `;
}

async function applySuggestedStatuts(stage) {
  const days = computeStageDays(stage);
  if (!days.length) { showFlash('Renseignez les dates du stage (onglet Préparation logistique) pour calculer l\'assiduité.', 'error'); return; }
  const candidats = candidatesForStage(stage.id).filter((c) => c.Statut === 'Stagiaire');
  const aPromouvoir = candidats.filter((c) => {
    const taux = presenceRateForCandidat(stage, c.id);
    return taux !== null && taux >= SEUIL_ASSIDUITE_FORME;
  });
  if (!aPromouvoir.length) { showFlash('Aucun stagiaire n\'atteint le seuil de présence pour le moment.', null); return; }
  if (!window.confirm(`Passer ${aPromouvoir.length} stagiaire(s) au statut Formé (seuil ${SEUIL_ASSIDUITE_FORME} % de présence atteint) ?`)) return;
  try {
    const actions = aPromouvoir.map((c) => ['UpdateRecord', physTable('Candidats_du_stage'), c.id, { Statut: 'Formé' }]);
    await DocFPGC.applyUserActions(actions);
    await loadTable('Candidats_du_stage');
    showFlash(`${aPromouvoir.length} stagiaire(s) passé(s) au statut Formé.`, 'ok');
    render();
  } catch (err) { flashError('Erreur', err); }
}

// Transfert groupé de tous les stagiaires "Formé" vers Annuaire_FPGC, en une seule confirmation
// (contrairement à l'ancien bouton par ligne, qui demandait confirmation à chaque fusion trouvée) —
// voir mergeOrCreateAnnuaireEntry ci-dessus pour la logique de fusion/création elle-même.
async function transferAllFormesToAnnuaire(stage) {
  const formes = candidatesForStage(stage.id).filter((c) => c.Statut === 'Formé');
  if (!formes.length) { showFlash('Aucun stagiaire au statut Formé à inscrire.', null); return; }
  if (!window.confirm(`Inscrire ${formes.length} stagiaire(s) formé(s) à l'annuaire (fusion automatique des fiches déjà existantes, sans confirmation individuelle) ?`)) return;
  let crees = 0, fusionnes = 0;
  try {
    for (const candidat of formes) {
      const match = findInAnnuaire(candidat.Nom, candidat.Prenom, candidat.Mel);
      const result = await mergeOrCreateAnnuaireEntry(candidat, stage, match);
      if (result === 'fusionne') fusionnes++; else crees++;
    }
    showFlash(`Annuaire mis à jour : ${crees} fiche(s) créée(s), ${fusionnes} fusionnée(s).`, 'ok');
    render();
  } catch (err) { flashError('Erreur au transfert groupé', err); }
}

/* -- Attestations de formation (page imprimable, sans dépendance externe) -- */
// Motif retenu (décision utilisateur : "Page imprimable par stagiaire") : window.open + document.write
// + window.print(), avec page-break-after pour enchaîner plusieurs attestations dans un seul job
// d'impression côté "Générer toutes les attestations" — cohérent avec le reste du widget qui
// n'utilise aucune librairie externe (pas de génération de PDF côté client).
const ATTESTATION_STYLE = `
  body { font-family: Arial, sans-serif; color: #1a1a1a; }
  .attestation-page { padding: 60px; page-break-after: always; }
  .attestation-page:last-child { page-break-after: auto; }
  .attestation-page h1 { font-size: 26px; text-align: center; margin-bottom: 40px; }
  .attestation-nom { font-size: 20px; font-weight: bold; text-align: center; margin: 16px 0; }
  .attestation-intitule { font-size: 17px; font-style: italic; text-align: center; margin: 16px 0 30px; }
  .attestation-details { margin: 0 auto 30px; border-collapse: collapse; }
  .attestation-details td { padding: 6px 14px; border-bottom: 1px solid #ddd; }
  .attestation-details td:first-child { font-weight: bold; color: #444; }
  .attestation-date { text-align: right; margin-top: 60px; }
`;

function buildAttestationHtml(stage, candidat, volumeH) {
  const niveau = stageNiveauRow(stage);
  return `
    <section class="attestation-page">
      <h1>Attestation de formation</h1>
      <p>Le présent document atteste que</p>
      <p class="attestation-nom">${escapeHtml(candidat.Nom || '')} ${escapeHtml(candidat.Prenom || '')}</p>
      <p>a suivi la formation :</p>
      <p class="attestation-intitule">${escapeHtml(stage.Intitule || '')}</p>
      <table class="attestation-details">
        <tr><td>Référence du stage</td><td>${escapeHtml(stage.Reference_de_stage || '—')}</td></tr>
        <tr><td>Niveau</td><td>${escapeHtml(niveau ? niveau.Niveau_du_stage : '—')}</td></tr>
        <tr><td>Dates</td><td>${fmtDateFr(stage.Date_de_debut_de_session)} au ${fmtDateFr(stage.Date_de_fin_de_session)}</td></tr>
        <tr><td>Volume horaire</td><td>${volumeH} heure(s)</td></tr>
      </table>
      <p class="attestation-date">Fait le ${fmtDateFr(Math.floor(Date.now() / 1000))}</p>
    </section>
  `;
}

function openAttestationWindow(bodyHtml) {
  const w = window.open('', '_blank');
  if (!w) { showFlash('La fenêtre d\'impression a été bloquée par le navigateur — autorisez les popups pour ce site puis réessayez.', 'error'); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Attestation de formation</title><style>${ATTESTATION_STYLE}</style></head><body>${bodyHtml}</body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

// Volume horaire suivi par un stagiaire : créneaux communs (sans sous-groupe) et créneaux de son sous-groupe. Les
// créneaux des sous-groupes ont lieu en parallèle : les additionner tous (calcul d'avant la revue du 13/12) comptait
// plusieurs fois les mêmes heures. Sans sous-groupe attribué, seuls les créneaux communs comptent (signalé à l'écran).
function volumeHoraireStagiaire(stage, candidat) {
  const sousGroupe = candidat && candidat.Sous_groupe;
  const suivis = planningForStage(stage.id).filter((p) => !p.Sous_groupe || p.Sous_groupe === sousGroupe);
  return (suivis.reduce((s, p) => s + (Number(p.Duree) || 0), 0) / 60).toFixed(1);
}
// Volume horaire d'un parcours complet (bilan du stage) : créneaux communs et créneaux du sous-groupe le plus chargé
function volumeHoraireStage(stage) {
  const planning = planningForStage(stage.id);
  const minutes = (liste) => liste.reduce((s, p) => s + (Number(p.Duree) || 0), 0);
  const groupes = [...new Set(planning.map((p) => p.Sous_groupe).filter(Boolean))];
  const parcoursDeGroupe = groupes.length ? Math.max(...groupes.map((g) => minutes(planning.filter((p) => p.Sous_groupe === g)))) : 0;
  return ((minutes(planning.filter((p) => !p.Sous_groupe)) + parcoursDeGroupe) / 60).toFixed(1);
}
// Stagiaires sans sous-groupe alors que le planning en prévoit : leur volume horaire ne compte que les créneaux communs
function sansSousGroupeAvecPlanningParGroupe(stage, candidats) {
  if (!planningForStage(stage.id).some((p) => p.Sous_groupe)) return [];
  return candidats.filter((c) => !c.Sous_groupe);
}

function genererAttestation(stage, candidat) {
  openAttestationWindow(buildAttestationHtml(stage, candidat, volumeHoraireStagiaire(stage, candidat)));
}

function genererToutesAttestations(stage) {
  const formes = candidatesForStage(stage.id).filter((c) => c.Statut === 'Formé').slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr'));
  if (!formes.length) { showFlash('Aucun stagiaire au statut Formé.', null); return; }
  openAttestationWindow(formes.map((c) => buildAttestationHtml(stage, c, volumeHoraireStagiaire(stage, c))).join(''));
}

function bindEmargement(stage) {
  bindEmargementCard(stage);

  document.querySelectorAll('.ass-statut').forEach((el) => el.addEventListener('change', async (e) => {
    const id = Number(e.target.getAttribute('data-cand-id'));
    try { await updateRecord('Candidats_du_stage', id, { Statut: e.target.value }); showFlash('Statut mis à jour.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  }));

  const btnSuggestions = document.getElementById('btnAppliquerSuggestions');
  if (btnSuggestions) btnSuggestions.addEventListener('click', () => applySuggestedStatuts(stage));

  const btnAnnuaire = document.getElementById('btnInscrireAnnuaire');
  if (btnAnnuaire) btnAnnuaire.addEventListener('click', () => transferAllFormesToAnnuaire(stage));

  document.querySelectorAll('.attest-one').forEach((el) => el.addEventListener('click', () => {
    const c = byId('Candidats_du_stage', Number(el.getAttribute('data-cand-id')));
    if (c) genererAttestation(stage, c);
  }));
  const btnAttestationsToutes = document.getElementById('btnAttestationsToutes');
  if (btnAttestationsToutes) btnAttestationsToutes.addEventListener('click', () => genererToutesAttestations(stage));
}
