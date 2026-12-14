/* Suivi FPGC v2 — gestion des stages : domaines/enquete-configuration.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Configuration de l'enquête de satisfaction (29e échange) — même principe */
/* que renderConfigFormulaire/bindConfigFormulaire ci-dessus, mais sans      */
/* colonne « Masquer » : aucune question du socle satisfaction ne se cache,  */
/* seul son caractère facultatif/obligatoire se configure (décision         */
/* explicite de l'utilisateur) — voir la note au-dessus de                  */
/* QUESTIONS_SATISFACTION. La clé Satisfaction_UUID est DISTINCTE de la clé  */
/* UUID du recrutement (voir buildSatisfactionLink) pour que l'anonymat de   */
/* l'enquête soit garanti même face à quelqu'un connaissant le lien de       */
/* recrutement.                                                             */
/* ---------------------------------------------------------------------- */

function renderConfigSatisfaction(stage) {
  const cfg = satisfactionConfigForStage(stage.id);
  const optionnelleSet = new Set(cfg.optionnelles);
  const jamaisConfigure = !(state.options.satisfactionConfig && state.options.satisfactionConfig[stage.id]);

  // 36e échange — même refonte (lien mis en avant + section repliable) que renderConfigFormulaire
  // ci-dessus ; une seule section ici puisque le socle satisfaction n'a pas de catégories, mais le
  // même habillage visuel (accordion-cat/accordion-head/q-row) pour rester cohérent à l'écran.
  let optionalCount = 0;
  const rowsHtml = QUESTIONS_SATISFACTION.map((q) => {
    const optionnelle = q.obligatoireFixe ? false : (jamaisConfigure ? !q.obligatoireParDefaut : optionnelleSet.has(q.id));
    if (optionnelle) optionalCount++;
    return `
      <div class="q-row">
        <div class="q-row-main"><span class="q-label">${escapeHtml(q.libelle)}</span></div>
        <div class="q-toggles">
          ${q.obligatoireFixe
            ? '<span class="q-type-tag">Toujours obligatoire</span>'
            : `<label class="q-toggle"><input type="checkbox" class="sc-opt" data-q-id="${q.id}" ${optionnelle ? 'checked' : ''}>Facultative</label>`}
        </div>
      </div>`;
  }).join('');

  const baseUrlDoc = state.options.baseUrlDocument || '';
  const baseUrl = pageUrlFor(state.options.pageIdEnqueteSatisfaction, state.options.baseUrlEnqueteSatisfaction);
  const link = buildSatisfactionLink(baseUrl, stage);
  const status = lienStatus(baseUrl, link);
  // 41e échange, tour suivant — le volet « Réglages techniques » (URL de base + numéro de page) a été
  // retiré de cette carte, même décision que pour renderConfigFormulaire ci-dessus : ces valeurs sont
  // désormais saisies directement par l'administrateur du document dans la table `Parametres_widget`.
  const setupNeedsAttention = !baseUrlDoc || !state.options.pageIdEnqueteSatisfaction;

  return `
    <div class="card">
      <div class="link-callout">
        <div class="link-callout-head">
          <div class="link-callout-title">${ICON_LINK}Diffuser l'enquête de satisfaction</div>
          <span class="badge badge-icon ${status.badgeClass}">${ICON_CHECK}${status.label}</span>
        </div>
        <p class="field-help" style="margin:0 0 10px;">Copiez ce lien et transmettez-le aux stagiaires une fois le stage terminé — l'accès reste possible avant la clôture du stage.</p>
        <div class="link-row">
          <input type="text" id="sc-link" readonly value="${escapeHtml(link)}" placeholder="Enregistrez la configuration pour générer le lien">
          <button type="button" class="btn btn-small btn-primary" id="sc-copy" ${link ? '' : 'disabled'}>${ICON_COPY}Copier</button>
        </div>
        <p class="status-note" id="sc-status"></p>
        ${setupNeedsAttention ? `<p id="sc-setup-warning" class="field-help" style="color:var(--danger);">⚠ Réglages techniques manquants (URL de base du document et/ou numéro de page). Ce n'est plus configurable depuis ce widget : demandez au propriétaire du document de renseigner l'adresse du document (administration, onglet Configuration) et de créer les pages (onglet Pages).</p>` : ''}
      </div>

      <h3 style="margin-top:22px;">Questions de l'enquête</h3>
      <p class="field-help">Chaque module du planning de ce stage (obligatoire ou complémentaire) est en plus évalué individuellement, sans configuration possible ici (voir enquete-satisfaction.js) — cette carte ne concerne que le socle commun de questions ci-dessous.</p>
      ${jamaisConfigure ? '<p class="field-help">Cette enquête n\'a pas encore été configurée pour ce stage : les réglages par défaut sont affichés ci-dessous — ajustez puis enregistrez.</p>' : ''}
      <div class="q-summary">
        <div class="q-summary-counts">
          <span class="count-pill">${QUESTIONS_SATISFACTION.length} questions du socle commun</span>
          <span class="count-pill">${optionalCount} facultative${optionalCount > 1 ? 's' : ''}</span>
        </div>
      </div>
      <div class="accordion-cat">
        <button type="button" class="accordion-head" id="sc-questions-toggle" aria-expanded="false" aria-controls="sc-questions-body">
          <div class="accordion-head-left">${ICON_CHEVRON}<span class="accordion-cat-name">Socle commun de questions</span></div>
          <span class="accordion-cat-meta">${QUESTIONS_SATISFACTION.length} question${QUESTIONS_SATISFACTION.length > 1 ? 's' : ''}</span>
        </button>
        <div class="accordion-body" id="sc-questions-body" hidden>${rowsHtml}</div>
      </div>
      <div class="actions-bar" style="margin-top:16px;"><button type="button" class="btn btn-primary" id="sc-save">Enregistrer la configuration</button></div>
      <p class="field-help">Ce bouton enregistre la sélection de questions (réglage de contenu). Le numéro de page et l'URL de base du document se règlent dans la page d'administration (onglets Configuration et Pages) — voir l'avertissement en tête de carte si le lien ne se génère pas encore. Ce lien est distinct de celui du recrutement et reste stable une fois généré. Il reste accessible avant même la clôture du stage (voulu) — seule une annulation du stage le ferme. ⚠ Un problème de cloisonnement des clés est en cours de correction côté règles ACL (voir acl-academies.md) : la clé du formulaire de recrutement ne doit pas, elle, donner accès à cette enquête.</p>
    </div>
  `;
}

function bindConfigSatisfaction(stage) {
  // Même discipline « pas de render() intermédiaire » que bindConfigFormulaire — voir sa note.
  // (41e échange, tour suivant — le disclosure sc-setup-toggle/sc-setup-body a été retiré, voir
  // renderConfigSatisfaction ci-dessus ; celui des questions, sc-questions-toggle, reste inchangé.)
  bindDisclosureToggle('sc-questions-toggle', 'sc-questions-body');

  document.getElementById('sc-save').addEventListener('click', async () => {
    const optionnelles = Array.from(document.querySelectorAll('.sc-opt')).filter((el) => el.checked).map((el) => el.getAttribute('data-q-id'));

    try {
      const nouvelleConfig = { ...state.options.satisfactionConfig, [stage.id]: { optionnelles } };
      await saveParametreWidget('satisfactionConfig', JSON.stringify(nouvelleConfig));
      // 41e échange, tour suivant — pageIdEnqueteSatisfaction n'est plus saisi depuis cette carte
      // (voir renderConfigSatisfaction) : on lit directement state.options, déjà repeuplé au
      // chargement du widget depuis Parametres_widget, table que l'administrateur du document édite
      // désormais lui-même dans Grist.
      const baseUrl = pageUrlFor(state.options.pageIdEnqueteSatisfaction, '');
      // Même principe que le lien de recrutement : généré une seule fois par stage, jamais réécrit.
      if (!stage.Satisfaction_UUID) {
        const uuid = generateUUID();
        const url = buildSatisfactionLink(baseUrl, { ...stage, Satisfaction_UUID: uuid });
        // Satisfaction_URL n'est écrit que si la colonne existe (voir hasColumn) : le lien affiché
        // dans cette carte est recalculé à chaque fois, la colonne ne sert qu'à la liste des liens.
        const champs = { Satisfaction_UUID: uuid };
        if (hasColumn('BD_Stages2', 'Satisfaction_URL')) champs.Satisfaction_URL = url;
        await updateRecord('BD_Stages2', stage.id, champs);
      } else if (!stage.Satisfaction_URL && baseUrl && hasColumn('BD_Stages2', 'Satisfaction_URL')) {
        // 41e échange, tour suivant — même filet de sécurité que côté recrutement (voir
        // bindConfigFormulaire) : complète Satisfaction_URL si un premier enregistrement a eu lieu
        // avant que l'administrateur ne renseigne baseUrlDocument/pageIdEnqueteSatisfaction dans
        // Parametres_widget, sans jamais toucher à la clé déjà distribuée.
        const url = buildSatisfactionLink(baseUrl, stage);
        await updateRecord('BD_Stages2', stage.id, { Satisfaction_URL: url });
      }
      showFlash('Configuration enregistrée.', 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });

  const copyBtn = document.getElementById('sc-copy');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const input = document.getElementById('sc-link');
    const statusEl = document.getElementById('sc-status');
    try {
      await navigator.clipboard.writeText(input.value);
      statusEl.textContent = 'Copié.';
    } catch (err) {
      input.removeAttribute('readonly'); input.select(); document.execCommand('copy'); input.setAttribute('readonly', 'true');
      statusEl.textContent = 'Copié (méthode de repli).';
    }
    setTimeout(() => { statusEl.textContent = ''; }, 2000);
  });
}

// Doublons de candidatures (09/11/2026) : même adresse mél, ou même nom et prénom, sans tenir compte
// de la casse ni des accents — règles de commun/normalisation.js. Sans ce module (widget collé dans
// le Custom Widget Builder), aucun doublon n'est signalé.
function doublonsDuStage(candidates) {
  return window.NormalisationFPGC ? window.NormalisationFPGC.doublonsCandidatures(candidates) : new Map();
}

function badgeDoublon(c, doublons, candidates) {
  const d = doublons.get(c.id);
  if (!d) return '';
  const noms = d.autres.map((id) => {
    const autre = candidates.find((x) => x.id === id);
    return autre ? `${autre.Nom || ''} ${autre.Prenom || ''} (${autre.Mel || 'sans mél'}, ${autre.Statut || 'sans statut'})`.trim() : '';
  }).filter(Boolean).join(' ; ');
  return ` <span class="badge badge-warn" title="${escapeHtml(`Doublon possible — ${d.motif} que : ${noms}`)}">Doublon possible</span>`;
}

function renderStagiaires(stage) {
  const candidates = candidatesForStage(stage.id);
  const doublons = doublonsDuStage(candidates);
  const counts = { Candidat: 0, "Liste d'attente": 0, Stagiaire: 0, 'Formé': 0, 'Non retenu': 0 };
  candidates.forEach((c) => { if (c.Statut in counts) counts[c.Statut]++; });
  const effectif = stage.Effectif_theorique || 0;
  // Restructuration (60e échange) : à ce stade du workflow, un candidat ne peut plus être choisi
  // "Formé" directement — ce statut ne s'obtient désormais que dans l'onglet « Émargement &
  // formation » (voir renderEmargement/applySuggestedStatuts), à partir de l'assiduité constatée.
  // Un candidat déjà "Formé" (import historique, ou retour en arrière depuis l'onglet 4) reste
  // affiché ici en badge en lecture seule plutôt qu'avec un sélecteur qui laisserait croire qu'on
  // peut encore choisir ce statut depuis cet écran.
  const statutOptions = ['Candidat', "Liste d'attente", 'Stagiaire', 'Non retenu'];
  // verdict d'éligibilité calculé par Grist (colonne Eligibilite), sauf « Sans prérequis » qui n'apprend rien
  const BADGE_ELIGIBILITE = { ok: 'badge-forme', attention: 'badge-attente', 'non-eligible': 'badge-nonretenu' };
  const badgeEligibilite = (c) => (c.Eligibilite && c.Eligibilite !== 'Sans prérequis' && Socle.ELIGIBILITES[c.Eligibilite]
    ? ` <span class="badge ${BADGE_ELIGIBILITE[Socle.ELIGIBILITES[c.Eligibilite]]}" title="Éligibilité calculée sur tout l'historique de la personne">${escapeHtml(c.Eligibilite)}</span>` : '');

  const rowsHtml = candidates.length ? candidates.slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr')).map((c) => {
    const statutCell = c.Statut === 'Formé'
      ? `<span class="badge ${STATUT_BADGE_CANDIDAT['Formé']}">Formé</span>`
      : `<select class="cand-statut" data-cand-id="${c.id}">${statutOptions.map((s) => `<option value="${s}" ${c.Statut === s ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
    return `<tr>
      <td>${escapeHtml(c.Nom || '')} ${escapeHtml(c.Prenom || '')}${badgeDoublon(c, doublons, candidates)}${badgeEligibilite(c)}</td>
      <td>${escapeHtml(c.Mel || '')}</td>
      <td>${statutCell}</td>
      <td>
        <div class="actions-bar">
          <button type="button" class="btn btn-small btn-secondary cand-eligibilite" data-cand-id="${c.id}">Éligibilité</button>
          <button type="button" class="btn btn-small btn-secondary cand-lien-perso" data-cand-id="${c.id}">${c.Lien_personnel ? 'Lien perso' : 'Générer le lien perso'}</button>
        </div>
      </td>
    </tr>`;
  }).join('') : '<tr><td colspan="4" class="empty-state">Aucune candidature pour ce stage.</td></tr>';

  return `
    <div class="card">
      <h3>Stagiaires</h3>
      <p class="section-sub">${counts.Stagiaire + counts['Formé']} validé(s) / ${effectif || '—'} places · ${counts.Candidat} en attente de décision · ${counts["Liste d'attente"]} en liste d'attente${counts['Formé'] ? ` · ${counts['Formé']} formé(s)` : ''}${doublons.size ? ` · <strong style="color:var(--warn);">${doublons.size} candidature(s) en doublon possible</strong>` : ''}</p>
      ${doublons.size ? '<p class="field-help">« Doublon possible » : même adresse mél, ou même nom et prénom, qu\'une autre candidature de ce stage (survolez le badge pour voir laquelle). Gardez-en une et passez les autres en « Non retenu ». Un même nom et prénom avec deux adresses différentes peut aussi être un homonyme.</p>' : ''}
      <p class="field-help">« Lien perso » retrouve ou (re)génère le lien personnel d'un candidat vers l'espace stagiaire (planning + émargement) — utile s'il l'a perdu, ou pour les candidatures déposées avant que l'URL de l'espace stagiaire soit configurée. Le statut « Formé » ne se choisit plus ici : il s'obtient dans l'onglet « Émargement & formation », à partir de l'assiduité constatée.</p>
      <table class="data-table">
        <thead><tr><th>Candidat</th><th>Email</th><th>Statut</th><th>Actions</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="actions-bar" style="margin-top:14px;">
        <button type="button" class="btn btn-primary" id="candAcceptAll">Accepter toutes les candidatures</button>
        <button type="button" class="btn btn-secondary" id="candCheckAllElig">Vérifier toutes les éligibilités</button>
        <button type="button" class="btn btn-secondary" id="candPublipostage" ${candidates.length ? '' : 'disabled'}>Exporter pour publipostage (CSV)</button>
      </div>
    </div>
    ${renderListeAttente(stage)}
    <div class="card">
      <h3>Ajouter des candidatures</h3>
      <div class="grid-3">
        <div class="field"><label for="candNom">Nom</label><input type="text" id="candNom"></div>
        <div class="field"><label for="candPrenom">Prénom</label><input type="text" id="candPrenom"></div>
        <div class="field"><label for="candMel">Email</label><input type="email" id="candMel"></div>
      </div>
      <div class="actions-bar"><button type="button" class="btn btn-secondary" id="candAddOne">Ajouter cette candidature</button></div>
      <div class="rgpd-reminder" style="margin-top:14px;">
        <strong>Rappel RGPD</strong> — les candidatures ajoutées ici (nom, prénom, adresse mél, puis
        les réponses du formulaire de recrutement) sont des données à caractère personnel :
        <ul>
          <li>ne saisissez que les données strictement nécessaires au traitement de la candidature (principe de minimisation) ;</li>
          <li>assurez-vous que les personnes concernées ont bien été informées de cette collecte (voir la mention « Données personnelles » en pied de page) ;</li>
          <li>ne collez une liste que si elle provient d'une source fiable (la personne elle-même, ou un service autorisé à la transmettre).</li>
        </ul>
      </div>
      <p class="field-help">Ou saisie groupée — une ligne par candidat, valeurs séparées par une tabulation ou un point-virgule : <span class="mono">Nom;Prénom;Email</span></p>
      <div class="field"><textarea id="candBulk" placeholder="Dupont;Jean;jean.dupont@ac-exemple.fr"></textarea></div>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="candAddBulk">Ajouter la liste</button></div>
    </div>
    ${renderConfigFormulaire(stage)}
  `;
}

async function addCandidatesBulk(stage, entriesBrutes) {
  // Mise en forme (NOM, Prénom, mél en minuscules) et lignes déjà présentes : une adresse mél déjà
  // connue pour ce stage, ou répétée dans la liste collée, n'est pas ajoutée une seconde fois.
  // Un même nom et prénom avec une autre adresse est ajouté (homonyme possible) et sera signalé
  // « Doublon possible » dans la liste.
  const N = window.NormalisationFPGC;
  const melsConnus = new Set(N ? candidatesForStage(stage.id).map((c) => N.cleMel(c.Mel)).filter(Boolean) : []);
  const ignorees = [];
  const entries = [];
  for (const brute of entriesBrutes) {
    const e = N ? N.normaliserChamps(brute) : brute;
    const cle = N ? N.cleMel(e.Mel) : '';
    if (cle && melsConnus.has(cle)) { ignorees.push(e.Mel); continue; }
    if (cle) melsConnus.add(cle);
    entries.push(e);
  }
  if (!entries.length) {
    showFlash(`Aucune candidature ajoutée : ${ignorees.length > 1 ? 'ces adresses mél sont' : 'cette adresse mél est'} déjà enregistrée(s) pour ce stage (${ignorees.join(', ')}).`, 'error');
    return;
  }
  const existing = candidatesForStage(stage.id).filter((c) => c.Statut === 'Candidat' || c.Statut === 'Stagiaire' || c.Statut === 'Formé').length;
  const effectif = stage.Effectif_theorique || Infinity;
  const withStatut = entries.map((e, i) => ({
    ...e,
    Stage: stage.id,
    Statut: (existing + i) < effectif ? 'Candidat' : "Liste d'attente",
  }));
  try {
    await addRecords('Candidats_du_stage', withStatut);
    showFlash(withStatut.length + ' candidature(s) ajoutée(s).'
      + (ignorees.length ? ` ${ignorees.length} ligne(s) ignorée(s), adresse mél déjà enregistrée pour ce stage : ${ignorees.join(', ')}.` : ''), 'ok');
    render();
  } catch (err) { flashError('Erreur', err); }
}

function findInAnnuaire(nom, prenom, mel) {
  const rows = T('Annuaire_FPGC');
  if (mel) {
    const m = rows.find((r) => normalize(r.Mel) === normalize(mel));
    if (m) return m;
  }
  if (nom && prenom) return rows.find((r) => normalize(r.Nom) === normalize(nom) && normalize(r.Prenom) === normalize(prenom));
  return null;
}

function categoriesFromReferences(refString) {
  if (!refString) return [];
  return refString.split(',').map((r) => r.trim()).filter(Boolean).map(decodeReferenceCategoryLabel).filter(Boolean);
}

function prerequisPourNiveau(niveauLabel) {
  return PREREQUIS_PAR_NIVEAU[niveauLabel] || null;
}

// Retourne un verdict structuré {status, message} sans effet de bord (utilisable pour un
// candidat seul comme pour une vérification groupée). status ∈ 'ok' | 'attention' | 'non-eligible'.
// Verdict de la colonne Eligibilite quand elle existe : calculé par Grist sur tout l'annuaire et toutes les
// candidatures, quelle que soit l'académie. À défaut, recherche dans la seule partie de l'annuaire visible ici.
function eligibiliteVerdict(candidat, stage) {
  const niveau = stageNiveauRow(stage);
  const niveauLabel = niveau ? niveau.Niveau_du_stage : null;
  const prereq = niveauLabel ? prerequisPourNiveau(niveauLabel) : null;
  const calcule = Socle.ELIGIBILITES[candidat.Eligibilite];
  if (calcule) {
    const precision = {
      'Sans prérequis': `aucun prérequis pour le niveau ${niveauLabel || '—'}.`,
      'Prérequis suivi': `prérequis ${prereq || ''} suivi (historique de tout le document, toutes académies).`,
      'Déjà formé à ce niveau': `déjà formé au niveau ${niveauLabel || '—'} : à vérifier (recyclage, doublon).`,
      "Inconnu de l'annuaire": `personne absente de l'annuaire et des stages précédents : prérequis ${prereq || ''} à vérifier.`,
      'Prérequis non trouvé': `prérequis ${prereq || ''} absent de l'historique de la personne (toutes académies) — décision laissée à l'équipe administrative.`,
    }[candidat.Eligibilite];
    return { status: calcule, message: `${candidat.Eligibilite} : ${precision}` };
  }
  if (!prereq) return { status: 'ok', message: `Aucun prérequis requis pour le niveau ${niveauLabel || '—'} — candidature éligible d'office.` };
  const match = findInAnnuaire(candidat.Nom, candidat.Prenom, candidat.Mel);
  if (!match) return { status: 'attention', message: `Prérequis ${prereq} requis pour ${niveauLabel} — aucune correspondance dans l'annuaire, à vérifier manuellement.` };
  const cats = categoriesFromReferences(match.References_de_stage);
  if (cats.includes(prereq)) return { status: 'ok', message: `Prérequis ${prereq} trouvé dans l'historique de l'annuaire (fiche ${match.Nom} ${match.Prenom}).` };
  return { status: 'non-eligible', message: `Prérequis ${prereq} non trouvé dans l'historique de la fiche annuaire ${match.Nom} ${match.Prenom} — décision laissée à l'équipe administrative.` };
}

function checkEligibilite(candidat, stage) {
  const v = eligibiliteVerdict(candidat, stage);
  showFlash(`${candidat.Nom} ${candidat.Prenom} : ${v.message}`, v.status === 'non-eligible' ? 'error' : (v.status === 'attention' ? null : 'ok'));
}

function checkAllEligibilites(stage) {
  const candidates = candidatesForStage(stage.id).filter((c) => c.Statut === 'Candidat' || c.Statut === "Liste d'attente");
  if (!candidates.length) { showFlash('Aucune candidature en attente de décision à vérifier.', null); return; }
  const rows = candidates.slice().sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr')).map((c) => {
    const v = eligibiliteVerdict(c, stage);
    const icon = v.status === 'ok' ? '✅' : (v.status === 'attention' ? '⚠️' : '⛔');
    return `<tr><td>${icon}</td><td>${escapeHtml(c.Nom || '')} ${escapeHtml(c.Prenom || '')}</td><td>${escapeHtml(v.message)}</td></tr>`;
  }).join('');
  const modal = openModal(`
    <h2>Vérification des éligibilités (${candidates.length})</h2>
    <table class="data-table"><thead><tr><th></th><th>Candidat</th><th>Résultat</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="modal-actions"><button type="button" class="btn btn-secondary" id="eligClose">Fermer</button></div>
  `);
  modal.querySelector('#eligClose').addEventListener('click', closeModal);
}

async function acceptAllCandidatures(stage) {
  const candidates = candidatesForStage(stage.id).filter((c) => c.Statut === 'Candidat');
  if (!candidates.length) { showFlash('Aucune candidature en attente à accepter.', null); return; }
  if (!window.confirm(`Accepter les ${candidates.length} candidature(s) en attente (statut → Stagiaire) ?`)) return;
  try {
    const actions = candidates.map((c) => ['UpdateRecord', physTable('Candidats_du_stage'), c.id, { Statut: 'Stagiaire' }]);
    await DocFPGC.applyUserActions(actions);
    await loadTable('Candidats_du_stage');
    showFlash(`${candidates.length} candidature(s) acceptée(s).`, 'ok');
    render();
  } catch (err) { flashError('Erreur', err); }
}

// Fusionne un candidat dans une fiche Annuaire_FPGC existante, ou en crée une nouvelle — logique
// commune réutilisée par transferAllFormesToAnnuaire (nouvel onglet 4, transfert groupé sans
// confirmation ligne par ligne, voir plus bas) : trouver la correspondance est déjà fait par
// l'appelant (findInAnnuaire), cette fonction ne fait que l'écriture.
async function mergeOrCreateAnnuaireEntry(candidat, stage, match) {
  const newRef = stage.Reference_de_stage;
  if (match) {
    const already = (match.References_de_stage || '').split(',').map((s) => s.trim()).filter(Boolean);
    const mergedRefs = already.includes(newRef) ? match.References_de_stage : [...already, newRef].join(', ');
    // 45e/46e échange : l'établissement et la fonction ne sont recopiés vers une fiche existante que
    // si le candidat apporte une valeur non vide, pour ne jamais effacer une info déjà consolidée par
    // un stage antérieur avec une candidature moins complète.
    const updates = { References_de_stage: mergedRefs };
    if (candidat.Nom_etablissement_d_affectation) updates.Nom_etablissement_d_affectation = candidat.Nom_etablissement_d_affectation;
    if (candidat.UAI_etablissement_d_affectation) updates.UAI_etablissement_d_affectation = candidat.UAI_etablissement_d_affectation;
    if (candidat.Fonction) updates.Fonction = candidat.Fonction;
    await updateRecord('Annuaire_FPGC', match.id, updates);
    return 'fusionne';
  }
  await addRecord('Annuaire_FPGC', {
    Nom: candidat.Nom, Prenom: candidat.Prenom, Mel: candidat.Mel,
    Academie_d_affectation: candidat.Academie_d_affectation || null,
    Grade_long: candidat.Grade_long || null,
    Discipline_d_exercice: candidat.Discipline_d_exercice || null,
    Fonction: candidat.Fonction || null,
    Nom_etablissement_d_affectation: candidat.Nom_etablissement_d_affectation || null,
    UAI_etablissement_d_affectation: candidat.UAI_etablissement_d_affectation || null,
    References_de_stage: newRef,
  });
  return 'cree';
}

function bindStagiaires(stage) {
  bindConfigFormulaire(stage);

  document.querySelectorAll('.cand-lien-perso').forEach((el) => el.addEventListener('click', () => {
    afficherLienPersonnel(byId('Candidats_du_stage', Number(el.getAttribute('data-cand-id'))));
  }));

  document.querySelectorAll('.cand-statut').forEach((el) => el.addEventListener('change', async (e) => {
    const id = Number(e.target.getAttribute('data-cand-id'));
    try { await updateRecord('Candidats_du_stage', id, { Statut: e.target.value }); showFlash('Statut mis à jour.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  }));
  document.querySelectorAll('.cand-eligibilite').forEach((el) => el.addEventListener('click', () => {
    checkEligibilite(byId('Candidats_du_stage', Number(el.getAttribute('data-cand-id'))), stage);
  }));
  document.getElementById('candAcceptAll').addEventListener('click', () => acceptAllCandidatures(stage));
  document.getElementById('candCheckAllElig').addEventListener('click', () => checkAllEligibilites(stage));
  document.getElementById('candPublipostage').addEventListener('click', () => telechargerPublipostage(stage));
  bindListeAttente(stage);

  document.getElementById('candAddOne').addEventListener('click', () => {
    const nom = document.getElementById('candNom').value.trim();
    const prenom = document.getElementById('candPrenom').value.trim();
    const mel = document.getElementById('candMel').value.trim();
    if (!nom && !mel) { showFlash('Merci de renseigner au moins un nom ou un email.', 'error'); return; }
    addCandidatesBulk(stage, [{ Nom: nom, Prenom: prenom, Mel: mel }]);
  });
  document.getElementById('candAddBulk').addEventListener('click', () => {
    const lines = document.getElementById('candBulk').value.split('\n').map((l) => l.trim()).filter(Boolean);
    const entries = lines.map((line) => {
      const parts = line.includes('\t') ? line.split('\t') : line.split(';');
      return { Nom: (parts[0] || '').trim(), Prenom: (parts[1] || '').trim(), Mel: (parts[2] || '').trim() };
    }).filter((e) => e.Nom || e.Mel);
    if (!entries.length) { showFlash('Aucune ligne valide détectée.', 'error'); return; }
    addCandidatesBulk(stage, entries);
  });
}
