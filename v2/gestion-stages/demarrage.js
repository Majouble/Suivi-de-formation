/* Suivi FPGC v2 — gestion des stages : demarrage.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Rendu racine et démarrage                                              */
/* ---------------------------------------------------------------------- */

// Corrigé le 2026-08-24 : changer de page Grist et revenir détruit puis recrée l'iframe du widget —
// state.route/stageId/stageTab (de simples variables JS) repartaient donc toujours de zéro
// ('accueil'), quelle que soit la vue consultée juste avant. sessionStorage survit à ce cycle
// destruction/recréation (il est attaché à l'origine du widget dans cet onglet de navigateur, pas à
// l'iframe elle-même) sans redémarrer à chaque fermeture complète du navigateur, contrairement à
// grist.setOption qui aurait en plus l'inconvénient d'être une préférence PARTAGÉE entre tous les
// utilisateurs de ce widget (voir la discussion sur "Mon académie", même piège). Enveloppé en
// try/catch : sessionStorage peut être indisponible dans certains contextes de navigation privée.
const NAV_STORAGE_KEY = 'fpgc:derniereVue';

function saveNavState() {
  try {
    sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify({ route: state.route, stageId: state.stageId, stageTab: state.stageTab }));
  } catch (err) { /* navigation privée ou stockage désactivé — pas grave, retour à l'accueil par défaut */ }
}

function restoreNavState() {
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    // Le stage consulté a pu être supprimé entre-temps (ou n'être plus visible pour cet utilisateur,
    // ex. filtrage académie) — dans ce cas on retombe sur l'accueil plutôt que sur un écran vide.
    if (saved.route === 'stage' && saved.stageId && T('BD_Stages2').some((s) => s.id === saved.stageId)) {
      state.route = 'stage';
      state.stageId = saved.stageId;
      state.stageTab = saved.stageTab || 'stagiaires';
    } else if (saved.route === 'parametres') {
      state.route = 'parametres';
    }
  } catch (err) { /* valeur corrompue — ignorée, retour à l'accueil par défaut */ }
}

// 62e échange, tour suivant — permet à formulaire-public.js/enquete-satisfaction.js (panneau "Liens
// de recrutement"/"Liens de satisfaction" affiché à un compte académique/national ouvrant l'une de
// ces pages directement, voir renderStaff() dans ces deux fichiers) d'ouvrir CE widget directement
// sur le bon stage/onglet, plutôt que d'obliger le personnel à le retrouver lui-même.
//
// Pourquoi localStorage plutôt qu'un paramètre d'URL (`?stageId=...`) : ce widget tourne dans un
// iframe dont l'URL est celle, FIXE, du fichier hébergé (choisie une fois pour toutes dans le
// sélecteur "Custom Widget" de Grist) — elle ne reflète PAS l'URL de la page Grist qui l'héberge.
// C'est précisément la raison pour laquelle une tentative similaire, côté candidat, a été abandonnée
// au 22e échange (voir la note d'architecture en tête de formulaire-public.js : « lire un paramètre
// depuis l'URL du widget » ne fonctionne pas de façon fiable pour cette raison). En revanche, TOUS
// les fichiers de ce projet sont hébergés sur la MÊME origine statique — localStorage est partagé par
// origine, quel que soit l'onglet/la fenêtre qui héberge chaque widget dans son iframe (localStorage
// n'est jamais cloisonné par onglet, seulement par origine) ; ceci reste vrai que le widget d'origine
// (formulaire-public.js/enquete-satisfaction.js) ouvre ce widget dans le MÊME onglet (`target="_top"`,
// comportement par défaut depuis le 63e échange, tour suivant — demande explicite de l'utilisateur) ou
// dans un nouvel onglet (Ctrl/Cmd+clic, comportement natif du navigateur, `target` n'y change rien). Le
// widget d'origine écrit une petite entrée juste avant l'ouverture ; ce widget la lit une seule fois au
// démarrage puis l'efface aussitôt (usage unique, pour ne jamais réappliquer un ancien clic lors
// d'une réouverture normale plus tard). Une entrée de plus de 30 secondes est ignorée par prudence —
// protection contre le cas où `removeItem` échouerait silencieusement (quota, navigation privée).
//
// **NON CONFIRMÉ EN CONDITIONS RÉELLES** : ce mécanisme (localStorage partagé entre iframes de widgets
// hébergés sur la même origine mais intégrés dans des pages/onglets Grist différents) n'a jamais été
// testé face à un vrai navigateur/document Grist dans ce projet — voir
// checklist-mise-en-production.md. Repli sans risque si ça ne fonctionne pas (partitionnement du
// stockage par certains navigateurs, etc.) : ce widget s'ouvre simplement sur sa dernière vue connue
// via restoreNavState(), exactement comme avant l'ajout de cette fonctionnalité — aucune régression
// possible, seulement une fonctionnalité de confort qui ne s'active pas.
const DEEP_LINK_STORAGE_KEY = 'fpgc:ouvrirStage';

function consumeDeepLinkStage() {
  try {
    const raw = localStorage.getItem(DEEP_LINK_STORAGE_KEY);
    if (!raw) return false;
    localStorage.removeItem(DEEP_LINK_STORAGE_KEY); // à usage unique, exploitable ou non
    const saved = JSON.parse(raw);
    if (!saved || !saved.stageId || !saved.ts || (Date.now() - saved.ts) > 30000) return false;
    // Le stage visé a pu être supprimé ou n'être plus visible pour cet utilisateur (filtrage
    // académie) entre le clic et l'ouverture — dans ce cas on ignore silencieusement l'entrée plutôt
    // que d'essayer d'ouvrir un stage inexistant, exactement comme restoreNavState() ci-dessus.
    if (!T('BD_Stages2').some((s) => s.id === saved.stageId)) return false;
    state.route = 'stage';
    state.stageId = saved.stageId;
    state.stageTab = saved.tab || 'stagiaires';
    return true;
  } catch (err) { return false; /* stockage indisponible/corrompu — pas grave, restoreNavState() prend le relais */ }
}

// v2 : questions des formulaires (table Formulaires) : formulaire publié par défaut de chaque genre, ou formulaire
// choisi pour le stage (colonnes Formulaire_recrutement / Formulaire_enquete), préchargés au démarrage
const QUESTIONS_PAR_STAGE = { Recrutement: { defaut: null, stages: {} }, 'Enquête': { defaut: null, stages: {} } };
let FORMULAIRES_V2 = [];
let DEPARTEMENTS_V2 = [];
async function chargerQuestionsFormulaires() {
  FORMULAIRES_V2 = await DocFPGC.lireFormulaires();
  try {
    const t = await DocFPGC.fetchTable('Departements');
    DEPARTEMENTS_V2 = t.id.map((id, i) => ({ id, Nom: t.Nom[i], Academie: t.Academie[i] }));
  } catch (err) { DEPARTEMENTS_V2 = []; /* référentiel absent ou illisible : liste de l'académie */ }
  for (const genre of ['Recrutement', 'Enquête']) {
    QUESTIONS_PAR_STAGE[genre].defaut = await DocFPGC.questions(genre, null);
    const colonne = genre === 'Enquête' ? 'Formulaire_enquete' : 'Formulaire_recrutement';
    for (const st of T('BD_Stages2').filter((x) => x[colonne])) QUESTIONS_PAR_STAGE[genre].stages[st.id] = await DocFPGC.questions(genre, st);
  }
}
function appliquerQuestionsDuStage(stageId) {
  const r = QUESTIONS_PAR_STAGE.Recrutement, e = QUESTIONS_PAR_STAGE['Enquête'];
  if (r.defaut) QUESTIONS_RECRUTEMENT = (stageId && r.stages[stageId]) || r.defaut;
  if (e.defaut) QUESTIONS_SATISFACTION = (stageId && e.stages[stageId]) || e.defaut;
  CATEGORIES_QUESTIONS_RECRUTEMENT = [...new Set(QUESTIONS_RECRUTEMENT.map((q) => q.categorie))];
}

function render() {
  const main = document.getElementById('main');
  appliquerQuestionsDuStage(state.route === 'stage' ? state.stageId : null);
  if (state.route === 'stage' && state.stageId) {
    main.innerHTML = renderStageWorkspace();
    bindStageWorkspace();
  } else if (state.route === 'parametres') {
    main.innerHTML = renderParametres();
    bindParametres();
  } else {
    state.route = 'accueil';
    main.innerHTML = renderAccueil();
    bindAccueil();
  }
  saveNavState();
}

document.getElementById('btnHome').addEventListener('click', () => { state.route = 'accueil'; state.stageId = null; render(); });
document.getElementById('btnSettings').addEventListener('click', openSettingsModal);
document.getElementById('btnTableMap').addEventListener('click', () => { state.route = 'parametres'; render(); });

async function boot() {
  try {
    await optionsReady;
    await loadAll();
    loadParametresWidgetIntoState();
    await chargerQuestionsFormulaires();
    if (!consumeDeepLinkStage()) restoreNavState();
    document.getElementById('topbarSub').textContent = `${T('BD_Stages2').length} stage(s) — ${T('Annuaire_FPGC').length} personnel(s) à l'annuaire`;
    render();
  } catch (err) {
    document.getElementById('topbarSub').textContent = 'Erreur de chargement';
    flashError("Erreur de chargement des données Grist — vérifier l'installation dans la page d'administration (onglet Installation)", err);
    console.error(err);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
