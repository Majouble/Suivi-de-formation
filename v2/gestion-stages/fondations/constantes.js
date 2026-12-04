/* [Suivi FPGC v2] Repris de la v1 (gestion-stage-fpgc/gestion-stage-fpgc.js, version 1.0.1-alpha.4) : interface inchangée ; lectures et écritures
   par DocFPGC (commun/doc-fpgc.js : socle, noms canoniques, colonnes absentes ignorées), réglages dans Config et
   dans chaque stage au lieu de Parametres_widget, questions des formulaires lues dans la table Formulaires. */
/* ============================================================================
   Gestion de stage FPGC — widget personnalisé Grist (5 onglets)
   Accès complet à l'API Grist (widget non lié à une seule table).
   ========================================================================== */

grist.ready({ requiredAccess: 'full' });

/* ---------------------------------------------------------------------- */
/* Constantes                                                              */
/* ---------------------------------------------------------------------- */

const TABLES = [
  'Reference', 'Annuaire_FPGC', 'BD_Stages2', 'Administration_et_logistique',
  'Candidats_du_stage', 'Intervenants_du_stage', 'Planning_du_stage', 'Enquete_de_satisfaction',
  'Modules_de_formation', 'Emargement_du_stage', 'Parametres_widget',
  'Satisfaction_modules', // 29e échange — évaluation individuelle de chaque module, voir renderCloture
];

const DEMI_JOURNEES = ['Matin', 'Après-midi'];

const PLANNING_SLOT_MINUTES = 30;
const PLANNING_START_HOUR = 8;  // 08h00
const PLANNING_END_HOUR = 20;   // 20h00
const PLANNING_SLOT_COUNT = ((PLANNING_END_HOUR - PLANNING_START_HOUR) * 60) / PLANNING_SLOT_MINUTES; // 24
const PLANNING_ROW_PX = 26;

const CATEGORY_CODE = { 'F1': '10', 'F2': '20', 'F3': '30', 'ESA': '40', 'Recyclage F1': '11', 'Recyclage F2': '21' };
const CATEGORY_LABEL_BY_CODE = Object.fromEntries(Object.entries(CATEGORY_CODE).map(([k, v]) => [v, k]));

// Prérequis de parcours par niveau de stage — codé en dur (comme CATEGORY_CODE ci-dessus) car ces
// enchaînements sont fixes dans le dispositif FPGC. Une valeur null/absente = aucun prérequis.
const PREREQUIS_PAR_NIVEAU = {
  'F2': 'F1',
  'F3': 'F2',
  'ESA': 'F3',
  'Recyclage F1': 'F1',
  'Recyclage F2': 'F2',
};

const STATUT_BADGE_STAGE = { 'Brouillon': 'badge-brouillon', 'Clôturé': 'badge-cloture', 'Annulé': 'badge-annule' };
const STATUT_BADGE_CANDIDAT = { 'Candidat': 'badge-candidat', "Liste d'attente": 'badge-attente', 'Stagiaire': 'badge-stagiaire', 'Formé': 'badge-forme', 'Non retenu': 'badge-nonretenu' };

/* ---------------------------------------------------------------------- */
/* Formulaire de recrutement — liste de questions codée en dur (refonte    */
/* du 18e échange, voir processus-gestion-stage.md). Chaque question       */
/* pointe vers une colonne réelle de Candidats_du_stage (plus de table de  */
/* bibliothèque ni de table de réponses génériques) ; l'utilisateur peut,  */
/* par stage, masquer une question ou la rendre optionnelle — ce réglage   */
/* est persisté dans la table `Parametres_widget` (voir plus bas), pas en  */
/* colonne dédiée par question. `dependsOn` déclare une question qui n'a   */
/* de sens que si une autre question précédente porte une valeur donnée    */
/* (ex. la gare de train n'apparaît que si le mode de transport choisi est */
/* "Train") — c'est le widget public (formulaire-public.js) qui applique   */
/* cette logique à l'affichage. Le type spécial 'Lien' (décharge de        */
/* responsabilité) n'attend aucune réponse : c'est un simple lien vers un  */
/* document externe, dont l'URL est elle-même un réglage partagé (table    */
/* `Parametres_widget`) plutôt qu'un champ codé en dur, puisqu'elle dépend */
/* d'un hébergement propre à chaque académie/document.                     */
/*                                                                          */
/* Pourquoi une table plutôt qu'un simple réglage de widget (grist.setOption*/
/* / onOptions), comme pour sousGroupesParStage ou intervenantColors plus  */
/* bas ? Parce que ce réglage doit être lu par DEUX widgets distincts : ce  */
/* widget principal (qui l'écrit depuis l'onglet Stagiaires) ET le widget  */
/* public formulaire-public.js (qui doit le lire pour savoir quelles       */
/* questions afficher). Or grist.setOption/onOptions est un stockage propre*/
/* à CHAQUE section de widget dans le document (chaque page où un widget   */
/* est posé a son propre stockage d'options, même si c'est le même fichier */
/* JS chargé deux fois) — un widget ne peut pas lire les options d'un      */
/* autre. Seule une vraie table Grist, lue via grist.docApi.fetchTable,    */
/* est visible depuis n'importe quel widget du document. D'où cette petite */
/* table générique (Cle/Valeur, valeurs JSON pour les objets) plutôt qu'un */
/* schéma dédié par réglage — même esprit que le choix initial (éviter la  */
/* prolifération de colonnes), juste réalisé différemment pour rester      */
/* lisible entre les deux widgets. Voir modele-de-donnees.md, 19e échange. */
/* ---------------------------------------------------------------------- */

let QUESTIONS_RECRUTEMENT = FormulairesDefaut.recrutement.map((q) => ({ ...q }));

let CATEGORIES_QUESTIONS_RECRUTEMENT = [...new Set(QUESTIONS_RECRUTEMENT.map((q) => q.categorie))];

/* ---------------------------------------------------------------------- */
/* Socle de l'enquête de satisfaction (29e échange) — copie exacte de       */
/* QUESTIONS_SATISFACTION dans enquete-satisfaction.js (même principe de    */
/* duplication volontaire que QUESTIONS_RECRUTEMENT ci-dessus, voir la note */
/* juste au-dessus). `obligatoireFixe: true` = jamais configurable depuis   */
/* l'écran ci-dessous (voir renderConfigSatisfaction/bindConfigSatisfaction */
/* plus bas) — contrairement au recrutement, aucune question du socle       */
/* satisfaction ne se masque, seul le caractère facultatif/obligatoire se   */
/* configure (décision explicite de l'utilisateur). Les questions par       */
/* module ne figurent pas ici : elles sont générées dynamiquement depuis    */
/* Planning_du_stage par enquete-satisfaction.js, pas configurables ici.    */
/* ---------------------------------------------------------------------- */

let QUESTIONS_SATISFACTION = FormulairesDefaut.enquete.map((q) => ({ ...q }));

// Échelle des réponses par module (voir enquete-satisfaction.js) — utilisée ici uniquement pour
// afficher le détail des réponses dans le bilan de clôture (renderCloture), jamais pour la saisie
// (ce widget ne construit pas le formulaire de satisfaction lui-même).
const ECHELLE_MODULE = ["Tout à fait d'accord", "Plutôt d'accord", 'Plutôt en désaccord', 'Totalement en désaccord'];
