/* Suivi FPGC v2 — gestion des stages : fondations/etat.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* État applicatif                                                        */
/* ---------------------------------------------------------------------- */

const state = {
  route: 'accueil',        // 'accueil' | 'stage'
  stageId: null,
  stageTab: 'stagiaires', // 'stagiaires' | 'preparation' | 'ingenierie' | 'emargement' | 'satisfaction' | 'cloture'
  monthCursor: new Date(),
  filterAcademie: '',
  myAcademieId: null,
  planningColorBy: 'intervenant', // 'intervenant' | 'modalite' | 'sous_groupe'
  // Bulle d'info stagiaire des sous-groupes (académie/fonction) : sgTooltipPinned référence
  // l'étiquette actuellement épinglée par un clic (null si aucune, ou si la bulle n'est affichée
  // que par survol/focus) ; sgTooltipDocBound évite de reposer deux fois l'écouteur global de
  // fermeture par clic extérieur (voir ensureStagiaireTooltipDocListener).
  sgTooltipPinned: null,
  sgTooltipDocBound: false,
  // formulaireConfig/dechargeUrl/baseUrlFormulairePublic sont ici de simples caches en mémoire,
  // peuplés depuis la table Parametres_widget par loadParametresWidgetIntoState() (voir plus haut)
  // — pas depuis grist.onOptions, contrairement aux trois autres réglages ci-dessous.
  options: {
    sousGroupesParStage: {}, intervenantColors: {}, tableMap: {}, formulaireConfig: {}, dechargeUrl: '', baseUrlFormulairePublic: '',
    // 29e échange :
    satisfactionConfig: {}, baseUrlEspaceStagiaire: '', baseUrlEnqueteSatisfaction: '',
    // 35e échange : au lieu de coller 3 fois l'URL complète d'une page Grist (recrutement, espace
    // stagiaire, satisfaction — qui ne diffèrent que par le numéro après « /p/ »), une seule URL de
    // base commune (baseUrlDocument) + un numéro de page par widget public. baseUrlFormulairePublic/
    // baseUrlEspaceStagiaire/baseUrlEnqueteSatisfaction ci-dessus sont conservés en repli pour les
    // documents déjà configurés à l'ancienne (voir pageUrlFor).
    baseUrlDocument: '', pageIdFormulairePublic: '', pageIdEspaceStagiaire: '', pageIdEnqueteSatisfaction: '',
    // 61e échange — même principe, pour la page statique donnees-personnelles.html (mention
    // d'information RGPD complète, liée depuis le pied de page — voir updateFooterLienDonnees). Pas
    // de repli « URL complète à l'ancienne » ici : ce réglage est entièrement nouveau, aucun document
    // existant n'a pu être configuré autrement avant ce jour.
    pageIdDonneesPersonnelles: '',
  },
};

// boot() (tout en bas du fichier) attend cette promesse avant le tout premier loadAll() : la
// correspondance des tables (state.options.tableMap, voir physTable ci-dessus) doit être connue
// avant le premier appel à grist.docApi.fetchTable, faute de quoi le chargement initial utiliserait
// les noms logiques bruts même quand une correspondance a été enregistrée par l'utilisateur.
let resolveOptionsReady;
const optionsReady = new Promise((resolve) => { resolveOptionsReady = resolve; });

grist.onOptions((opts) => {
  opts = opts || {};
  state.myAcademieId = opts.myAcademieId || null;
  state.options.sousGroupesParStage = opts.sousGroupesParStage || {};
  // Couleur de planning choisie manuellement par intervenant (id -> "#rrggbb"), voir "modifier le
  // créneau" — persistée en option de widget plutôt qu'en colonne Grist (registre auxiliaire léger,
  // même logique que sousGroupesParStage ci-dessus).
  state.options.intervenantColors = opts.intervenantColors || {};
  // Correspondance table logique -> table réelle, voir l'onglet Paramètres (physTable ci-dessus).
  state.options.tableMap = opts.tableMap || {};
  // formulaireConfig/dechargeUrl/baseUrlFormulairePublic ne viennent PAS de grist.onOptions (voir la
  // note au-dessus de QUESTIONS_RECRUTEMENT) — ils sont peuplés depuis la table Parametres_widget par
  // loadParametresWidgetIntoState(), appelée dans boot() après le premier loadAll().
  resolveOptionsReady();
  if (DB.BD_Stages2) render();
});

/* ---------------------------------------------------------------------- */
/* Entrée = valider, Alt+Entrée = retour à la ligne (zones multi-lignes)   */
/* ---------------------------------------------------------------------- */
// Comportement global plutôt qu'un handler par formulaire : Entrée dans un champ texte déclenche
// le même effet qu'un clic sur le bouton d'action associé, sans devoir localiser la souris. Pour
// les <textarea>, Entrée seule valide aussi ; Alt+Entrée (ou toute autre touche de modification)
// n'est pas interceptée, ce qui laisse le navigateur insérer un retour à la ligne comme d'habitude.

function firstButtonIn(el) {
  if (!el) return null;
  if (el.matches && el.matches('button')) return el;
  if (!el.querySelector) return null;
  return el.querySelector('.btn-primary') || el.querySelector('button');
}

// Cherche le bouton d'action associé à un champ : d'abord dans son propre groupe (ligne partagée
// avec un bouton, ex. "Nom du sous-groupe" + "Créer"), sinon en balayant les éléments suivants —
// en remontant d'un niveau à chaque fois qu'un niveau est épuisé — jusqu'à la limite de la carte
// ou de la fenêtre modale englobante.
function findEnterTarget(field) {
  const boundary = field.closest('.modal, .card') || document.body;
  let node = field.closest('.grid-2, .grid-3, .grid-4, .field') || field;
  while (node && node !== boundary && boundary.contains(node)) {
    let sib = node.nextElementSibling;
    while (sib) {
      const btn = firstButtonIn(sib);
      if (btn) return btn;
      sib = sib.nextElementSibling;
    }
    node = node.parentElement;
  }
  return boundary.querySelector('.btn-primary');
}

function triggerEnterSubmit(field) {
  const explicitId = field.getAttribute('data-enter-submit');
  const explicitBtn = explicitId ? document.getElementById(explicitId) : null;
  const btn = (explicitBtn && !explicitBtn.disabled) ? explicitBtn : findEnterTarget(field);
  if (btn && !btn.disabled) btn.click();
}

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const el = e.target;
  if (el.tagName === 'TEXTAREA') {
    if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      // Insertion manuelle du retour à la ligne : contrairement à une touche de caractère normale,
      // le navigateur n'insère PAS de saut de ligne pour Alt+Entrée par défaut (Alt est traité
      // comme un modificateur d'accélérateur clavier, pas de saisie de texte) — il faut donc le
      // faire nous-mêmes plutôt que de simplement laisser passer l'événement.
      e.preventDefault();
      const start = el.selectionStart, end = el.selectionEnd;
      el.value = el.value.slice(0, start) + '\n' + el.value.slice(end);
      el.selectionStart = el.selectionEnd = start + 1;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (e.shiftKey || e.ctrlKey || e.metaKey) return; // autres combinaisons : comportement par défaut du navigateur
    e.preventDefault();
    triggerEnterSubmit(el);
    return;
  }
  if (el.tagName !== 'INPUT') return;
  if (['checkbox', 'radio', 'file', 'button', 'submit', 'reset'].includes(el.type)) return;
  if (e.altKey || e.shiftKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  triggerEnterSubmit(el);
});
