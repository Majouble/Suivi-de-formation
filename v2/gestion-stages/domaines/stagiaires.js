/* Suivi FPGC v2 — gestion des stages : domaines/stagiaires.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Onglet 1 — Stagiaires                                                   */
/* ---------------------------------------------------------------------- */

function candidatesForStage(stageId) { return T('Candidats_du_stage').filter((c) => c.Stage === stageId); }

/* ---------------------------------------------------------------------- */
/* Configuration du formulaire de recrutement (18e échange) — remplace     */
/* l'ancien écran de sélection dans une bibliothèque Grist par une liste   */
/* fixe de questions (QUESTIONS_RECRUTEMENT) : l'utilisateur choisit, par   */
/* stage, lesquelles masquer ou rendre optionnelles. Une fois enregistré,   */
/* un lien public est généré (UUID + URL, écrits sur BD_Stages2) — ce lien  */
/* n'a pas encore de widget public réel derrière lui à ce stade (à venir),  */
/* mais la référence de stage et la clé sont prêtes pour l'écriture future  */
/* dans Candidats_du_stage (colonne Formulaire_UUID, clé Link Key ACL).     */
/* ---------------------------------------------------------------------- */

function formulaireConfigForStage(stageId) {
  const cfg = (state.options.formulaireConfig && state.options.formulaireConfig[stageId]) || {};
  return { masquees: cfg.masquees || [], optionnelles: cfg.optionnelles || [] };
}

// Pas de `masquees` ici : contrairement au recrutement, aucune question du socle satisfaction ne se
// masque — voir la note au-dessus de QUESTIONS_SATISFACTION. `globale` (obligatoireFixe) est filtrée
// à la lecture même si elle apparaissait par erreur dans `optionnelles` (ex. donnée corrompue).
function satisfactionConfigForStage(stageId) {
  const cfg = (state.options.satisfactionConfig && state.options.satisfactionConfig[stageId]) || {};
  return { optionnelles: (cfg.optionnelles || []).filter((id) => id !== 'globale') };
}

// 22e échange : ce lien n'embarque plus la référence du stage (`stage=...`) ni une clé lue et
// comparée côté client (`key=...`) — un test réel a montré qu'accorder à l'anonyme une Lecture
// sur BD_Stages2 suffisamment large pour que le widget public retrouve « son » stage exposait, de
// fait, la colonne clé secrète de TOUS les stages (et leurs métadonnées) à quiconque détenait
// un seul lien valide, ce qui revient à distribuer la clé secrète de chaque stage à tout le monde.
// Le paramètre ci-dessous se termine par un underscore : c'est la convention Grist de « Link Key »
// (voir acl-academies.md §13/§15), qui rend sa valeur disponible dans les règles ACL sous
// user.LinkKey.<nom>. Nommé `UUID_` pour correspondre à user.LinkKey.UUID, le nom que l'utilisateur
// a effectivement retenu et validé en conditions réelles sur le document de test (23e échange —
// voir acl-academies.md, confirmation que le mécanisme Link Key fonctionne bien depuis une page
// Custom Widget). **24e échange** : la colonne elle-même a aussi été renommée sur le document réel,
// de `Formulaire_UUID` à `UUID` (renommage fait directement par l'utilisateur dans Grist, pas par
// une livraison de fichier .grist) — `stage.UUID` ci-dessous suit ce renommage ; seule la copie sur
// `Candidats_du_stage` garde le nom `Formulaire_UUID` (table différente, non renommée). La règle ACL
// de Lecture sur BD_Stages2 compare alors rec.UUID à user.LinkKey.UUID : Grist ne renvoie au widget
// public QUE la ligne du stage correspondant (zéro ligne si la clé ne correspond à rien), jamais
// la table entière — voir formulaire-public.js (resolveStage) qui n'a donc plus besoin de
// connaître la référence du stage à l'avance ni de comparer quoi que ce soit lui-même.
// 45e échange (tour suivant, x2) : `style=singlePage` masque le bandeau/menu/panneau natifs de
// Grist SANS casser la lecture de la clé Link Key par la règle ACL — mais seulement s'il est placé
// AVANT le paramètre Link Key dans la chaîne de requête. Un premier essai l'avait ajouté APRÈS
// (`?UUID_=...&style=singlePage`) : un test réel de l'utilisateur sur le document de production a
// montré que ça casse la lecture de l'UUID par la règle ACL. Un second test, ordre inversé
// (`?style=singlePage&UUID_=...`), a confirmé que ça fonctionne. Cause probable, non confirmée
// techniquement depuis cet environnement (pas d'accès au code source de Grist ni à un moteur Grist
// réel) : le chemin de chargement de page emprunté par `style=singlePage` semble ne reconstruire
// `user.LinkKey` qu'à partir des paramètres qui LE SUIVENT dans la chaîne de requête — ceux placés
// avant seraient perdus. `buildLinkKeyUrl` ci-dessous centralise donc la construction : `style=
// singlePage` est TOUJOURS écrit en premier, avant la clé Link Key elle-même. Voir
// `processus-gestion-stage.md` (45e échange) pour le détail complet.
function buildLinkKeyUrl(baseUrl, keyName, keyValue) {
  if (!baseUrl || !keyValue) return '';
  const sep = baseUrl.includes('?') ? '&' : '?';
  const params = new URLSearchParams();
  params.set(keyName, keyValue);
  return baseUrl.trim() + sep + 'style=singlePage&' + params.toString();
}

// 22e échange : ce lien n'embarque plus la référence du stage (`stage=...`) ni une clé lue et
// comparée côté client (`key=...`) — un test réel a montré qu'accorder à l'anonyme une Lecture
// sur BD_Stages2 suffisamment large pour que le widget public retrouve « son » stage exposait, de
// fait, la colonne clé secrète de TOUS les stages (et leurs métadonnées) à quiconque détenait
// un seul lien valide, ce qui revient à distribuer la clé secrète de chaque stage à tout le monde.
// Le paramètre ci-dessous se termine par un underscore : c'est la convention Grist de « Link Key »
// (voir acl-academies.md §13/§15), qui rend sa valeur disponible dans les règles ACL sous
// user.LinkKey.<nom>. Nommé `UUID_` pour correspondre à user.LinkKey.UUID, le nom que l'utilisateur
// a effectivement retenu et validé en conditions réelles sur le document de test (23e échange —
// voir acl-academies.md, confirmation que le mécanisme Link Key fonctionne bien depuis une page
// Custom Widget). **24e échange** : la colonne elle-même a aussi été renommée sur le document réel,
// de `Formulaire_UUID` à `UUID` (renommage fait directement par l'utilisateur dans Grist, pas par
// une livraison de fichier .grist) — `stage.UUID` ci-dessous suit ce renommage ; seule la copie sur
// `Candidats_du_stage` garde le nom `Formulaire_UUID` (table différente, non renommée). La règle ACL
// de Lecture sur BD_Stages2 compare alors rec.UUID à user.LinkKey.UUID : Grist ne renvoie au widget
// public QUE la ligne du stage correspondant (zéro ligne si la clé ne correspond à rien), jamais
// la table entière — voir formulaire-public.js (resolveStage) qui n'a donc plus besoin de
// connaître la référence du stage à l'avance ni de comparer quoi que ce soit lui-même.
function buildRecrutementLink(baseUrl, stage) {
  if (!baseUrl || !stage.UUID) return '';
  return buildLinkKeyUrl(baseUrl, 'UUID_', stage.UUID);
}

// 29e échange — même mécanisme que buildRecrutementLink ci-dessus, mais pour l'enquête de
// satisfaction : clé DISTINCTE (Satisfaction_UUID, pas UUID) pour qu'une réponse ne puisse jamais
// être reliée à une candidature — voir acl-academies.md §16 et enquete-satisfaction.js.
function buildSatisfactionLink(baseUrl, stage) {
  if (!baseUrl || !stage.Satisfaction_UUID) return '';
  return buildLinkKeyUrl(baseUrl, 'SatisfactionUUID_', stage.Satisfaction_UUID);
}

// 29e échange — lien personnel vers espace-stagiaire.html, généré par formulaire-public.js au
// moment de la candidature (voir ce fichier) mais reconstructible ici pour un candidat plus ancien
// qui n'en a pas encore un (ex. candidature déposée avant que baseUrlEspaceStagiaire soit configuré),
// ou pour le régénérer si le candidat l'a perdu — voir regenererLienPersonnel plus bas.
function buildLienPersonnel(baseUrl, uuidPersonnel) {
  if (!baseUrl || !uuidPersonnel) return '';
  return buildLinkKeyUrl(baseUrl, 'CandidatUUID_', uuidPersonnel);
}

async function regenererLienPersonnel(candidat) {
  const baseUrl = pageUrlFor(state.options.pageIdEspaceStagiaire, state.options.baseUrlEspaceStagiaire);
  if (!baseUrl) { showFlash("Configurez d'abord l'URL de base du document et le numéro de la page « espace stagiaire » (carte « Configurer le formulaire de recrutement »).", 'error'); return; }
  // FPGC-05 (70e échange +1) : toujours générer un NOUVEL UUID, même si l'ancien existe — c'est le
  // but même de « Régénérer » : invalider un lien/mot de passe compromis. L'ancienne expression
  // `candidat.UUID_personnel || generateUUID()` réutilisait l'UUID existant quand il était présent,
  // rendant la rotation sans effet. Côté espace-stagiaire.js, toute valeur mémorisée en localStorage
  // (reconnexion automatique) devient invalide dès le prochain chargement : la comparaison
  // r.UUID_personnel === cleConnue échoue, l'écran de connexion s'affiche — révocation automatique.
  const uuid = generateUUID();
  const lien = buildLienPersonnel(baseUrl, uuid);
  try {
    await updateRecord('Candidats_du_stage', candidat.id, { UUID_personnel: uuid, Lien_personnel: lien });
    showFlash('Nouveau lien personnel généré — l\'ancien accès est révoqué.', 'ok');
    render();
  } catch (err) { flashError('Erreur', err); }
}

function afficherLienPersonnel(candidat) {
  const lien = candidat.Lien_personnel;
  const uuid = candidat.UUID_personnel;
  // 39e échange (tour suivant, x4) : jusqu'ici cette fenêtre n'exposait que le lien complet — aucun
  // endroit ne montrait la valeur "brute" nécessaire au nouvel écran de connexion mél + mot de passe
  // d'espace-stagiaire.js (le champ mot de passe de ce formulaire écrit exactement dans
  // Candidats_du_stage.UUID_personnel, voir la note d'architecture d'espace-stagiaire.js). Un membre
  // de l'équipe qui voulait le communiquer devait rouvrir la grille Grist brute pour aller chercher
  // cette colonne à la main — corrigé en l'affichant ici, copiable, à côté du lien.
  const body = lien
    ? `<div class="field"><label>Lien personnel de ${escapeHtml(candidat.Nom || '')} ${escapeHtml(candidat.Prenom || '')}</label>
        <div class="link-row"><input type="text" id="lp-input" readonly value="${escapeHtml(lien)}"><button type="button" class="btn btn-small btn-secondary" id="lp-copy">Copier</button></div>
      </div>
      <div class="field"><label>Mot de passe (écran de connexion « espace stagiaire »)</label>
        <div class="link-row"><input type="text" id="lp-mdp" readonly value="${escapeHtml(uuid || '')}"><button type="button" class="btn btn-small btn-secondary" id="lp-mdp-copy">Copier</button></div>
        <p class="field-help">À communiquer avec l'adresse mél du candidat pour l'écran de connexion mél + mot de passe — c'est la même valeur que celle contenue dans le lien personnel ci-dessus, juste isolée pour être plus facile à transmettre (téléphone, SMS...) qu'un lien complet.</p>
      </div>`
    : `<p class="field-help">Aucun lien personnel enregistré pour ce candidat — cliquez sur « Régénérer » pour en créer un (nécessite que l'URL de l'espace stagiaire soit configurée).</p>`;
  const modal = openModal(`
    <h2>Lien personnel — espace stagiaire</h2>
    ${body}
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="lp-regen">Régénérer</button>
      <button type="button" class="btn btn-secondary" id="lp-close">Fermer</button>
    </div>
  `);
  const copyBtn = modal.querySelector('#lp-copy');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(modal.querySelector('#lp-input').value); showFlash('Copié.', 'ok'); }
    catch (err) { flashError('Erreur de copie', err); }
  });
  const copyMdpBtn = modal.querySelector('#lp-mdp-copy');
  if (copyMdpBtn) copyMdpBtn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(modal.querySelector('#lp-mdp').value); showFlash('Copié.', 'ok'); }
    catch (err) { flashError('Erreur de copie', err); }
  });
  modal.querySelector('#lp-regen').addEventListener('click', async () => { closeModal(); await regenererLienPersonnel(candidat); });
  modal.querySelector('#lp-close').addEventListener('click', closeModal);
}

// 36e échange — icônes en ligne (SVG, trait fin) réutilisées par les cartes « Diffuser… » ci-dessous
// (recrutement et satisfaction) : chevron d'accordéon/repli, lien, copier, coche de statut. Pas de
// dépendance externe — cohérent avec le reste du widget qui n'utilise que du HTML/JS natif.
const ICON_CHEVRON = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"></path></svg>';
const ICON_LINK = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 15l6-6"></path><path d="M11 5.5l1-1a3.5 3.5 0 0 1 5 5l-1 1"></path><path d="M13 18.5l-1 1a3.5 3.5 0 0 1-5-5l1-1"></path></svg>';
const ICON_COPY = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="1"></rect><path d="M5 15V5a2 2 0 0 1 2-2h10"></path></svg>';
const ICON_CHECK = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"></path></svg>';

// Statut affiché à côté du lien à diffuser (recrutement ou satisfaction) : « warn » tant que les
// réglages techniques ne sont pas complets ou que le lien n'a pas encore été généré (premier
// enregistrement), « ok » une fois qu'il y a un vrai lien à copier.
function lienStatus(baseUrl, link) {
  if (!baseUrl) return { badgeClass: 'badge-warn', label: 'Réglages à compléter' };
  if (!link) return { badgeClass: 'badge-warn', label: 'À enregistrer' };
  return { badgeClass: 'badge-forme', label: 'Prêt à partager' };
}

function renderConfigFormulaire(stage) {
  const cfg = formulaireConfigForStage(stage.id);
  const masqueeSet = new Set(cfg.masquees);
  const optionnelleSet = new Set(cfg.optionnelles);
  const jamaisConfigure = !(state.options.formulaireConfig && state.options.formulaireConfig[stage.id]);

  // 36e échange — refonte de l'écran (accordéon repliable par catégorie + lien mis en avant), voir
  // acl-academies.md et la maquette « Formulaire de recrutement — refonte » (Option A). Les compteurs
  // ci-dessous alimentent le résumé affiché au-dessus de la liste (totalQuestions/maskedCount/
  // optionalCount) ; optionalCount exclut la question de type « Lien » (décharge), qui n'a pas de
  // case Facultative (elle se masque ou s'affiche, sans notion de caractère facultatif).
  let totalQuestions = 0;
  let maskedCount = 0;
  let optionalCount = 0;

  const sectionsHtml = CATEGORIES_QUESTIONS_RECRUTEMENT.map((cat, catIndex) => {
    const qs = QUESTIONS_RECRUTEMENT.filter((q) => q.categorie === cat).sort((a, b) => a.ordre - b.ordre);
    let shownCount = 0;
    const rowsHtml = qs.map((q) => {
      const masquee = jamaisConfigure ? false : masqueeSet.has(q.id);
      const optionnelle = jamaisConfigure ? !q.obligatoireParDefaut : optionnelleSet.has(q.id);
      totalQuestions++;
      if (masquee) maskedCount++; else shownCount++;
      if (q.type !== 'Lien' && optionnelle) optionalCount++;
      const dependance = q.dependsOn ? `<p class="field-help" style="margin:4px 0 0;">↳ affichée seulement si « ${escapeHtml(QUESTIONS_RECRUTEMENT.find((p) => p.id === q.dependsOn.question).libelle)} » = ${escapeHtml(q.dependsOn.equals)}</p>` : '';
      const note = q.note ? `<p class="field-help" style="margin:4px 0 0;">${escapeHtml(q.note)}</p>` : '';
      if (q.type === 'Lien') {
        return `
          <div class="q-row">
            <div class="q-row-main">
              <span class="q-label">${escapeHtml(q.libelle)}</span>
              <span class="q-type-tag">${escapeHtml(q.type)}</span>
              ${dependance}${note}
              <input type="text" class="fc-decharge-url" placeholder="https://.../decharge-responsabilite.pdf" value="${escapeHtml(state.options.dechargeUrl || '')}" style="margin-top:6px;max-width:100%;">
            </div>
            <div class="q-toggles">
              <label class="q-toggle"><input type="checkbox" class="fc-mask" data-q-id="${q.id}" ${masquee ? 'checked' : ''}>Masquer</label>
            </div>
          </div>`;
      }
      return `
        <div class="q-row">
          <div class="q-row-main">
            <span class="q-label">${escapeHtml(q.libelle)}</span>
            <span class="q-type-tag">${escapeHtml(q.type)}</span>
            ${dependance}${note}
          </div>
          <div class="q-toggles">
            <label class="q-toggle"><input type="checkbox" class="fc-mask" data-q-id="${q.id}" ${masquee ? 'checked' : ''}>Masquer</label>
            <label class="q-toggle"><input type="checkbox" class="fc-opt" data-q-id="${q.id}" ${optionnelle ? 'checked' : ''}>Facultative</label>
          </div>
        </div>`;
    }).join('');
    const bodyId = 'fc-cat-body-' + catIndex;
    return `
      <div class="accordion-cat">
        <button type="button" class="accordion-head" data-fc-cat-toggle aria-expanded="false" aria-controls="${bodyId}">
          <div class="accordion-head-left">${ICON_CHEVRON}<span class="accordion-cat-name">${escapeHtml(cat)}</span></div>
          <span class="accordion-cat-meta">${shownCount} / ${qs.length} affichées</span>
        </button>
        <div class="accordion-body" id="${bodyId}" hidden>${rowsHtml}</div>
      </div>`;
  }).join('');

  const baseUrl = pageUrlFor(state.options.pageIdFormulairePublic, state.options.baseUrlFormulairePublic);
  const link = buildRecrutementLink(baseUrl, stage);
  const status = lienStatus(baseUrl, link);
  // 41e échange, tour suivant — le volet « Réglages techniques du document » (URL de base + numéros
  // de page) a été retiré de cette carte à la demande de l'utilisateur : ces réglages sont désormais
  // saisis directement par l'administrateur du document dans la table `Parametres_widget` (voir
  // saveParametreWidget/loadParametresWidgetIntoState plus haut), plutôt que via ce formulaire. Cette
  // carte se contente de lire state.options.baseUrlDocument (repeuplé au chargement du widget) pour
  // savoir si le lien peut se générer, et d'orienter vers la table sinon.
  const setupNeedsAttention = !state.options.baseUrlDocument;

  return `
    <div class="card">
      <div class="link-callout">
        <div class="link-callout-head">
          <div class="link-callout-title">${ICON_LINK}Diffuser le formulaire de recrutement</div>
          <span class="badge badge-icon ${status.badgeClass}">${ICON_CHECK}${status.label}</span>
        </div>
        <p class="field-help" style="margin:0 0 10px;">Copiez ce lien et transmettez-le aux candidats potentiels de ce stage — ils pourront candidater sans créer de compte.</p>
        <div class="link-row">
          <input type="text" id="fc-link" readonly value="${escapeHtml(link)}" placeholder="Enregistrez la configuration pour générer le lien">
          <button type="button" class="btn btn-small btn-primary" id="fc-copy" ${link ? '' : 'disabled'}>${ICON_COPY}Copier</button>
        </div>
        <p class="status-note" id="fc-status"></p>
        ${setupNeedsAttention ? `<p id="fc-setup-warning" class="field-help" style="color:var(--danger);">⚠ Réglages techniques manquants (URL de base du document et/ou numéros de page). Ce n'est plus configurable depuis ce widget : demandez à l'administrateur du document Grist de renseigner les clés <code>baseUrlDocument</code>, <code>pageIdFormulairePublic</code> et <code>pageIdEspaceStagiaire</code> directement dans la table « Parametres_widget » (colonnes Cle/Valeur), puis rouvrez ce widget.</p>` : ''}
      </div>

      <h3 style="margin-top:22px;">Questions du formulaire</h3>
      <p class="field-help">Nom, prénom et adresse mél sont toujours demandés sur le formulaire et ne se configurent pas ici. Les questions ci-dessous sont fixes (codées dans le widget) ; vous choisissez, pour ce stage, lesquelles masquer ou rendre facultatives.</p>
      ${jamaisConfigure ? '<p class="field-help">Ce formulaire n\'a pas encore été configuré pour ce stage : les réglages par défaut sont affichés ci-dessous — ajustez puis enregistrez.</p>' : ''}
      <div class="q-summary">
        <div class="q-summary-counts">
          <span class="count-pill">${totalQuestions} questions</span>
          <span class="count-pill">${CATEGORIES_QUESTIONS_RECRUTEMENT.length} catégories</span>
          <span class="count-pill">${maskedCount} masquée${maskedCount > 1 ? 's' : ''}</span>
          <span class="count-pill">${optionalCount} facultative${optionalCount > 1 ? 's' : ''}</span>
        </div>
        <button type="button" class="btn btn-secondary btn-small" id="fc-toggle-all">Tout déplier</button>
      </div>
      ${sectionsHtml}
      <div class="actions-bar" style="margin-top:16px;"><button type="button" class="btn btn-primary" id="fc-save">Enregistrer la configuration</button></div>
      <p class="field-help">Ce bouton enregistre la sélection de questions et l'URL de décharge ci-dessus (réglages de contenu). Les réglages techniques (URL de base du document, numéros de page) se configurent désormais directement dans la table « Parametres_widget », par l'administrateur du document Grist — voir l'avertissement en tête de carte si le lien ne se génère pas encore. Le lien reste stable une fois généré (même si vous modifiez les questions ensuite) — seule la sélection de questions affichées change, pas l'adresse. La page publique elle-même reste à construire et à héberger séparément ; ce lien n'est fonctionnel qu'une fois cette page en place et les règles ACL de lecture/écriture anonyme posées sur le document (voir acl-academies.md).</p>
    </div>
  `;
}

// Bascule accessible d'un panneau repliable (accordéon de catégorie ou disclosure de réglages) :
// pure manipulation du DOM déjà en place (hidden + aria-expanded), jamais un appel à render() — voir
// la note dans bindConfigFormulaire ci-dessous sur pourquoi un re-rendu intermédiaire est à éviter
// ici. Réutilisée par bindConfigFormulaire et bindConfigSatisfaction (36e échange).
function bindDisclosureToggle(triggerId, bodyId) {
  const trigger = document.getElementById(triggerId);
  const body = document.getElementById(bodyId);
  if (!trigger || !body) return;
  trigger.addEventListener('click', () => {
    const isOpen = trigger.getAttribute('aria-expanded') === 'true';
    body.hidden = isOpen;
    trigger.setAttribute('aria-expanded', String(!isOpen));
  });
}

function bindConfigFormulaire(stage) {
  // Toutes les modifications de cette carte (cases à cocher, URL de décharge) ne sont lues qu'au
  // moment d'Enregistrer, en une seule fois — volontairement pas de handler "change" qui appellerait
  // render() en cours de route : un re-rendu intermédiaire reconstruit tout le HTML de la carte depuis
  // state.options et effacerait les cases déjà cochées mais pas encore enregistrées (piège déjà
  // rencontré ailleurs dans ce widget avec un re-rendu destructif). Même logique pour
  // l'ouverture/fermeture de l'accordéon ci-dessous : un pur bascule de `hidden` sur le DOM déjà
  // rendu, jamais un render(). (41e échange, tour suivant — le volet « Réglages techniques » et son
  // disclosure fc-setup-toggle/fc-setup-body ont été retirés, voir renderConfigFormulaire ci-dessus.)

  const catToggles = Array.from(document.querySelectorAll('[data-fc-cat-toggle]'));
  const toggleAllBtn = document.getElementById('fc-toggle-all');
  const updateToggleAllLabel = () => {
    if (!toggleAllBtn) return;
    const allOpen = catToggles.length > 0 && catToggles.every((btn) => btn.getAttribute('aria-expanded') === 'true');
    toggleAllBtn.textContent = allOpen ? 'Tout replier' : 'Tout déplier';
  };
  catToggles.forEach((btn) => {
    btn.addEventListener('click', () => {
      const body = document.getElementById(btn.getAttribute('aria-controls'));
      const isOpen = btn.getAttribute('aria-expanded') === 'true';
      if (body) body.hidden = isOpen;
      btn.setAttribute('aria-expanded', String(!isOpen));
      updateToggleAllLabel();
    });
  });
  if (toggleAllBtn) {
    toggleAllBtn.addEventListener('click', () => {
      const allOpen = catToggles.every((btn) => btn.getAttribute('aria-expanded') === 'true');
      catToggles.forEach((btn) => {
        const body = document.getElementById(btn.getAttribute('aria-controls'));
        if (body) body.hidden = allOpen;
        btn.setAttribute('aria-expanded', String(!allOpen));
      });
      updateToggleAllLabel();
    });
  }

  document.getElementById('fc-save').addEventListener('click', async () => {
    const masquees = Array.from(document.querySelectorAll('.fc-mask')).filter((el) => el.checked).map((el) => el.getAttribute('data-q-id'));
    const optionnelles = Array.from(document.querySelectorAll('.fc-opt')).filter((el) => el.checked).map((el) => el.getAttribute('data-q-id'));
    const dechargeUrlEl = document.querySelector('.fc-decharge-url');
    const dechargeUrl = dechargeUrlEl ? dechargeUrlEl.value.trim() : (state.options.dechargeUrl || '');

    try {
      // Écrit dans la table Parametres_widget (pas grist.setOption) : ces réglages doivent être
      // lisibles par les widgets publics (formulaire-public.js, espace-stagiaire.js), voir la note
      // au-dessus de QUESTIONS_RECRUTEMENT expliquant pourquoi grist.setOption ne convient pas ici.
      const nouvelleConfig = { ...state.options.formulaireConfig, [stage.id]: { masquees, optionnelles } };
      await saveParametreWidget('formulaireConfig', JSON.stringify(nouvelleConfig));
      // dechargeUrl est un réglage commun à toutes les académies : réservé aux propriétaires et au
      // national par les règles d'accès. On ne l'écrit donc que s'il a réellement changé, pour qu'une
      // académie puisse enregistrer la configuration de son formulaire sans y toucher.
      if (dechargeUrl !== (state.options.dechargeUrl || '')) await saveParametreWidget('dechargeUrl', dechargeUrl);
      // 41e échange, tour suivant — baseUrlDocument/pageIdFormulairePublic/pageIdEspaceStagiaire ne
      // sont plus saisis depuis cette carte (voir renderConfigFormulaire) : on lit directement
      // state.options, déjà repeuplé au chargement du widget depuis Parametres_widget, table que
      // l'administrateur du document édite désormais lui-même dans Grist.
      const baseUrl = pageUrlFor(state.options.pageIdFormulairePublic, '');
      // Le lien (UUID + URL) n'est généré qu'une seule fois par stage — un enregistrement ultérieur
      // met à jour la sélection de questions sans jamais changer l'adresse déjà distribuée.
      if (!stage.UUID) {
        const uuid = generateUUID();
        const url = buildRecrutementLink(baseUrl, { ...stage, UUID: uuid });
        await updateRecord('BD_Stages2', stage.id, { UUID: uuid, Formulaire_URL: url });
      } else if (!stage.Formulaire_URL && baseUrl) {
        // 41e échange, tour suivant — filet de sécurité rendu plus utile depuis que baseUrlDocument/
        // pageIdFormulairePublic sont configurés séparément (par l'administrateur, dans
        // Parametres_widget) plutôt qu'au même moment que ce bouton : si un premier enregistrement a
        // eu lieu avant que ces réglages ne soient renseignés, l'UUID a été figé mais Formulaire_URL
        // est resté vide (voir formulaire-public.js, qui lit ce champ directement pour le panneau
        // staff — 41e échange). On le complète ici dès que baseUrl est disponible, sans jamais
        // toucher à l'UUID déjà distribué.
        const url = buildRecrutementLink(baseUrl, stage);
        await updateRecord('BD_Stages2', stage.id, { Formulaire_URL: url });
      }
      showFlash('Configuration enregistrée.', 'ok');
      render();
    } catch (err) { flashError('Erreur', err); }
  });

  const copyBtn = document.getElementById('fc-copy');
  if (copyBtn) copyBtn.addEventListener('click', async () => {
    const input = document.getElementById('fc-link');
    const statusEl = document.getElementById('fc-status');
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
