/* Suivi FPGC v2 — gestion des stages : domaines/liens.js (revue du 13/12, 2.0.0-alpha.2). Les fichiers du widget forment
   un seul script (chargés dans l'ordre de index.html, noms partagés).
   État des liens d'un stage et gestes associés :
   - carte « Liens du stage » (onglet Préparation) : lien de recrutement et lien d'enquête ouverts ou fermés, jusqu'à
     quand, liens personnels valables ou échus ; « Nouvelle clé » révoque un lien (décision du 30/11 : une nouvelle clé
     révoque, prolonger garde le même lien) ;
   - publipostage (onglet Stagiaires) : CSV d'une ligne par candidat avec son lien personnel, à fusionner dans un mél ;
   - liste d'attente (onglet Stagiaires) : quand une place se libère, propose de remonter les premiers inscrits, dans
     l'ordre d'arrivée des candidatures (numéro de ligne : il ne se falsifie pas, contrairement à une date envoyée par
     le formulaire) ; repère des candidatures sans décision depuis plus de 15 jours (spécification).
   Définit : renderEtatLiens, bindEtatLiens, csvPublipostage, telechargerPublipostage, renderListeAttente,
     bindListeAttente, candidaturesSansDecision, finLienPersonnel.
   Utilise : T, byId, updateRecord, hasColumn, DocFPGC, Socle, render, showFlash, flashError, escapeHtml, fmtDateFr,
     generateUUID, candidatesForStage, pageUrlFor, buildRecrutementLink, buildSatisfactionLink, buildLienPersonnel,
     state. */

const STATUTS_RETENUS = ['Stagiaire', 'Formé'];
const STATUTS_SANS_DECISION = ['Candidat', "Liste d'attente"];
const JOURS_ALERTE_CANDIDATURE = 15;
const SECONDES_PAR_JOUR = 86400;

// Durée de validité des liens d'enquête et personnels après la fin du stage (Config › general), 0 compris
function joursLiensApresStage() {
  return Socle.joursApresStage(DocFPGC.modele && DocFPGC.modele.general);
}
// Jour (epoch, minuit UTC) jusqu'auquel un lien personnel vaut : prolongation, sinon fin du stage + N jours
function finLienPersonnel(candidat, stage) {
  if (candidat.Lien_expire_le) return candidat.Lien_expire_le;
  if (!stage || !stage.Date_de_fin_de_session) return null;
  return stage.Date_de_fin_de_session + joursLiensApresStage() * SECONDES_PAR_JOUR;
}
function finRecrutement(stage) {
  return stage.Recrutement_jusqu_au || stage.Date_de_debut_de_session || null;
}
function finEnquete(stage) {
  if (stage.Enquete_jusqu_au) return stage.Enquete_jusqu_au;
  return stage.Date_de_fin_de_session ? stage.Date_de_fin_de_session + joursLiensApresStage() * SECONDES_PAR_JOUR : null;
}
// Libellé d'état d'un lien : la colonne formule de validité (calculée par Grist, lue par les règles d'accès) fait foi
function etatLien(valide, fin, cle) {
  if (!cle) return { classe: 'badge-warn', texte: 'Pas encore de clé' };
  if (valide === undefined) return { classe: 'badge-warn', texte: 'Validité non calculée (installation v2 à faire)' };
  if (valide) return { classe: 'badge-forme', texte: fin ? `Ouvert jusqu'au ${fmtDateFr(fin)}` : 'Ouvert, sans date de fin' };
  return { classe: 'badge-nonretenu', texte: fin ? `Fermé (depuis le ${fmtDateFr(fin)} ou stage clos)` : 'Fermé' };
}

/* ---------- Carte « Liens du stage » (onglet Préparation) ---------- */
function renderEtatLiens(stage) {
  const candidats = candidatesForStage(stage.id);
  const avecCle = candidats.filter((c) => c.UUID_personnel);
  const valables = avecCle.filter((c) => c.Lien_valide);
  const retenusEchus = avecCle.filter((c) => STATUTS_RETENUS.includes(c.Statut) && c.Lien_valide === false);
  const enAttente = avecCle.filter((c) => STATUTS_SANS_DECISION.includes(c.Statut));
  const recrutement = etatLien(stage.Recrutement_valide, finRecrutement(stage), stage.UUID);
  const enquete = etatLien(stage.Enquete_valide, finEnquete(stage), stage.Satisfaction_UUID);
  const sansFin = stage.UUID && stage.Recrutement_valide && !finRecrutement(stage);
  const ligne = (titre, etat, bouton, aide) => `<tr><td>${titre}</td><td><span class="badge ${etat.classe}">${escapeHtml(etat.texte)}</span>${aide ? `<div class="field-help">${aide}</div>` : ''}</td><td>${bouton}</td></tr>`;
  return `
    <div class="card">
      <h3>Liens du stage</h3>
      <p class="section-sub">État calculé par Grist (les règles d'accès lisent les mêmes colonnes). Pour prolonger un lien, changez sa date dans la carte « Diffusion » : le lien ne change pas. « Nouvelle clé » coupe aussitôt l'ancien lien ; il faut alors diffuser le nouveau.</p>
      <table class="data-table">
        <thead><tr><th>Lien</th><th>État</th><th></th></tr></thead>
        <tbody>
          ${ligne('Recrutement', recrutement, stage.UUID ? '<button type="button" class="btn btn-small btn-danger" id="liensNouvelleCleRecrutement">Nouvelle clé</button>' : '', sansFin ? 'Ni date de fin du recrutement ni date de début du stage : le lien reste ouvert tant que le stage n\'est pas clôturé.' : '')}
          ${ligne('Enquête de satisfaction', enquete, stage.Satisfaction_UUID ? '<button type="button" class="btn btn-small btn-danger" id="liensNouvelleCleEnquete">Nouvelle clé</button>' : '', '')}
          ${ligne('Liens personnels (espace stagiaire)', { classe: valables.length ? 'badge-forme' : 'badge-warn', texte: `${valables.length} valable(s) sur ${avecCle.length}` }, '', [
            retenusEchus.length ? `${retenusEchus.length} stagiaire(s) dont le lien est échu (prolonger : colonne « Lien personnel valable jusqu'au », ou « Lien perso » › Régénérer).` : '',
            enAttente.length ? `${enAttente.length} candidature(s) sans décision : leur lien ne montre que l'état de la candidature.` : '',
            `Durée : fin du stage + ${joursLiensApresStage()} jour(s), réglable dans l'administration.`,
          ].filter(Boolean).join(' '))}
        </tbody>
      </table>
    </div>`;
}
function bindEtatLiens(stage) {
  const nouvelleCle = (bouton, colonneCle, colonneLien, construire, pageId, libelle) => {
    if (!bouton) return;
    bouton.addEventListener('click', async () => {
      if (!window.confirm(`Créer une nouvelle clé pour le lien ${libelle} ? L'ancien lien ne fonctionnera plus : il faudra diffuser le nouveau.`)) return;
      const cle = generateUUID();
      const champs = { [colonneCle]: cle };
      // colonne texte de la v1 (lien écrit par le widget) : remise à jour pour ne pas garder l'ancien lien
      if (hasColumn('BD_Stages2', colonneLien)) champs[colonneLien] = construire(pageUrlFor(pageId, ''), { ...stage, [colonneCle]: cle });
      try {
        await updateRecord('BD_Stages2', stage.id, champs);
        showFlash(`Nouvelle clé enregistrée : l'ancien lien ${libelle} est révoqué.`, 'ok');
        render();
      } catch (err) { flashError('Erreur', err); }
    });
  };
  nouvelleCle(document.getElementById('liensNouvelleCleRecrutement'), 'UUID', 'Formulaire_URL', buildRecrutementLink, state.options.pageIdFormulairePublic, 'de recrutement');
  nouvelleCle(document.getElementById('liensNouvelleCleEnquete'), 'Satisfaction_UUID', 'Satisfaction_URL', buildSatisfactionLink, state.options.pageIdEnqueteSatisfaction, "d'enquête");
}

/* ---------- Publipostage (onglet Stagiaires) ---------- */
// Cellule CSV : guillemets doublés ; une valeur saisie par un candidat qui commence par = + - @ (formule de tableur)
// est neutralisée par une apostrophe, pour qu'Excel ne l'exécute pas à l'ouverture
function celluleCsv(valeur) {
  let texte = String(valeur === null || valeur === undefined ? '' : valeur);
  if (/^[=+\-@\t\r]/.test(texte)) texte = "'" + texte;
  return /[";\n\r]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
}
function lienPersonnelDe(candidat) {
  if (candidat.Lien_espace) return candidat.Lien_espace;
  if (candidat.Lien_personnel) return candidat.Lien_personnel;
  return buildLienPersonnel(pageUrlFor(state.options.pageIdEspaceStagiaire, state.options.baseUrlEspaceStagiaire), candidat.UUID_personnel);
}
function csvPublipostage(stage) {
  const entetes = ['Nom', 'Prénom', 'Mél', 'Statut', 'Sous-groupe', 'Stage', "Lien de l'espace stagiaire", 'Lien valable', "Valable jusqu'au"];
  const lignes = candidatesForStage(stage.id)
    .filter((c) => c.Statut !== 'Non retenu')
    .sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr') || (a.Prenom || '').localeCompare(b.Prenom || '', 'fr'))
    .map((c) => {
      const fin = finLienPersonnel(c, stage);
      return [c.Nom, c.Prenom, c.Mel, c.Statut, c.Sous_groupe, stage.Intitule || stage.Reference_de_stage, c.UUID_personnel ? lienPersonnelDe(c) : '', c.Lien_valide ? 'oui' : 'non', c.Lien_valide && fin ? fmtDateFr(fin) : ''];
    });
  // BOM : accents lus correctement par Excel ; point-virgule : séparateur attendu par un Excel français
  return '\uFEFF' + [entetes, ...lignes].map((l) => l.map(celluleCsv).join(';')).join('\r\n') + '\r\n';
}
function telechargerPublipostage(stage) {
  const contenu = csvPublipostage(stage);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
  a.download = `publipostage-${String(stage.Reference_de_stage || stage.id).replace(/[^\w-]+/g, '_')}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  showFlash("Fichier de publipostage téléchargé : une ligne par candidat (sauf « Non retenu ») avec son lien personnel. À utiliser dans le publipostage de la messagerie, puis à supprimer du poste.", 'ok');
}

/* ---------- Liste d'attente et candidatures sans décision (onglet Stagiaires) ---------- */
// Places à proposer : effectif moins les candidatures retenues et celles qui attendent une décision (même calcul que
// la formule d'initialisation du statut, côté formulaire public)
function placesAProposer(stage, candidats) {
  const effectif = Number(stage.Effectif_theorique) || 0;
  if (!effectif) return 0;
  const occupees = candidats.filter((c) => c.Statut === 'Candidat' || STATUTS_RETENUS.includes(c.Statut)).length;
  return Math.max(0, effectif - occupees);
}
function premiersEnAttente(candidats, nombre) {
  return candidats.filter((c) => c.Statut === "Liste d'attente").sort((a, b) => a.id - b.id).slice(0, nombre);
}
// Candidatures « Candidat » déposées depuis plus de 15 jours sans décision (repère de la spécification)
function candidaturesSansDecision(candidats) {
  const limite = Date.now() / 1000 - JOURS_ALERTE_CANDIDATURE * SECONDES_PAR_JOUR;
  return candidats.filter((c) => c.Statut === 'Candidat' && c.Cree_le && c.Cree_le < limite);
}
function renderListeAttente(stage) {
  const candidats = candidatesForStage(stage.id);
  const proposes = premiersEnAttente(candidats, placesAProposer(stage, candidats));
  const anciennes = candidaturesSansDecision(candidats);
  if (!proposes.length && !anciennes.length) return '';
  return `
    <div class="card" style="border-color:var(--warn);">
      ${proposes.length ? `<p><strong>${proposes.length} place(s) à proposer</strong> : premier(s) de la liste d'attente, dans l'ordre d'arrivée des candidatures : ${proposes.map((c) => `${escapeHtml(c.Prenom || '')} ${escapeHtml(c.Nom || '')}${c.Cree_le ? ` (déposée le ${fmtDateFr(c.Cree_le)})` : ''}`).join(', ')}.</p>
        <div class="actions-bar"><button type="button" class="btn btn-primary" id="attenteRemonter">Remonter en candidature (statut Candidat)</button></div>
        <p class="field-help">La candidature repasse au statut « Candidat » : la décision (Stagiaire ou Non retenu) reste à prendre ci-dessous.</p>` : ''}
      ${anciennes.length ? `<p class="field-help" style="color:var(--warn);">${anciennes.length} candidature(s) sans décision depuis plus de ${JOURS_ALERTE_CANDIDATURE} jours : ${anciennes.map((c) => `${escapeHtml(c.Prenom || '')} ${escapeHtml(c.Nom || '')}`).join(', ')}.</p>` : ''}
    </div>`;
}
function bindListeAttente(stage) {
  const bouton = document.getElementById('attenteRemonter');
  if (!bouton) return;
  bouton.addEventListener('click', async () => {
    const candidats = candidatesForStage(stage.id);
    const proposes = premiersEnAttente(candidats, placesAProposer(stage, candidats));
    if (!proposes.length) return;
    try {
      await DocFPGC.applyUserActions(proposes.map((c) => ['UpdateRecord', physTable('Candidats_du_stage'), c.id, { Statut: 'Candidat' }]));
      await loadTable('Candidats_du_stage');
      showFlash(`${proposes.length} candidature(s) remontée(s) de la liste d'attente.`, 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });
}
