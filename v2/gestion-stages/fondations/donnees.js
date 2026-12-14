/* Suivi FPGC v2 — gestion des stages : fondations/donnees.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Couche de données Grist                                                 */
/* ---------------------------------------------------------------------- */

const DB = {};

// Correspondance table logique (nom utilisé par le code, voir TABLES ci-dessus) -> nom réel de la
// table dans le document Grist effectivement ouvert. Alimentée depuis l'écran "Paramètres" (onglet
// dédié, voir renderParametres/bindParametres) et persistée en option de widget (tableMap) ; une
// entrée absente ou vide = utiliser le nom logique tel quel. Le reste du code continue de désigner
// les tables par leur nom logique partout (DB, T(), byId()...) — seule la frontière avec l'API Grist
// (fetchTable / applyUserActions) traduit vers le nom réel, ici.
// v2 : les noms réels des tables sont réglés dans l'administration (Installation › Noms des tables) et traduits par
// DocFPGC : le widget garde les noms du v17.
function physTable(tableId) {
  return tableId;
}

async function loadTable(tableId) {
  const data = await DocFPGC.fetchTable(physTable(tableId));
  const cols = Object.keys(data).filter((k) => k !== 'id');
  const rows = data.id.map((id, i) => {
    const row = { id };
    cols.forEach((c) => { row[c] = data[c][i]; });
    return row;
  });
  // `cols` reflète les colonnes RÉELLEMENT présentes sur le document (fetchTable renvoie une clé
  // par colonne existante, même pour une table à 0 ligne) — mémorisé ici pour que hasColumn()
  // ci-dessous puisse distinguer une colonne optionnelle pas encore créée sur le document réel
  // d'une colonne existante simplement vide. Voir hasColumn() pour pourquoi c'est nécessaire.
  DB[tableId] = { rows, byId: new Map(rows.map((r) => [r.id, r])), cols: new Set(cols) };
  return DB[tableId];
}

// Certaines colonnes ajoutées à ce projet restent optionnelles tant que l'utilisateur ne les a pas
// posées sur le document réel (ex. Planning_du_stage.Sous_groupe, 59e échange — voir
// checklist-mise-en-production.md §1/§7). Lire un champ absent renvoie silencieusement `undefined`
// (déjà géré partout dans ce fichier), mais ÉCRIRE un champ absent d'une table lève une erreur
// Grist fatale (« [Sandbox] KeyError '<colonne>' ») qui bloque toute la création/modification, pas
// seulement la valeur de ce champ. Ce garde-fou permet d'omettre le champ des actions d'écriture
// tant que la colonne n'existe pas, plutôt que de bloquer l'ensemble du formulaire — dès que la
// colonne est ajoutée sur le document réel, elle est automatiquement détectée au prochain
// chargement de la table, sans qu'aucun code n'ait besoin d'être republié.
function hasColumn(tableId, colName) {
  return !!(DB[tableId] && DB[tableId].cols && DB[tableId].cols.has(colName));
}

async function loadAll() {
  await Promise.all(TABLES.map(loadTable));
}

// Table `Parametres_widget` (Cle Text, Valeur Text) : réglages partagés entre ce widget et le futur
// widget public (formulaire-public.js), voir la note au-dessus de QUESTIONS_RECRUTEMENT expliquant
// pourquoi grist.setOption ne convient pas ici. Les objets (ex. formulaireConfig) sont stockés en
// JSON dans Valeur ; les chaînes simples (URL) sont stockées telles quelles.
function paramWidgetRaw(cle) {
  const row = T('Parametres_widget').find((r) => r.Cle === cle);
  return row ? row.Valeur : '';
}

function loadParametresWidgetIntoState() {
  // niveaux de formation et seuil d'assiduité du document (Config › formation)
  if (DocFPGC.modele) appliquerFormation(DocFPGC.modele.formation);
  let cfg = {};
  try { cfg = JSON.parse(paramWidgetRaw('formulaireConfig') || '{}'); } catch (err) { cfg = {}; }
  state.options.formulaireConfig = cfg;
  state.options.dechargeUrl = paramWidgetRaw('dechargeUrl') || '';
  state.options.baseUrlFormulairePublic = paramWidgetRaw('baseUrlFormulairePublic') || '';
  // 29e échange — mêmes réglages partagés, pour l'espace pédagogique (espace-stagiaire.js) et
  // l'enquête de satisfaction (enquete-satisfaction.js), voir la note au-dessus de QUESTIONS_RECRUTEMENT.
  let cfgSat = {};
  try { cfgSat = JSON.parse(paramWidgetRaw('satisfactionConfig') || '{}'); } catch (err) { cfgSat = {}; }
  state.options.satisfactionConfig = cfgSat;
  state.options.baseUrlEspaceStagiaire = paramWidgetRaw('baseUrlEspaceStagiaire') || '';
  state.options.baseUrlEnqueteSatisfaction = paramWidgetRaw('baseUrlEnqueteSatisfaction') || '';
  // 35e échange — voir la note dans state.options ci-dessus.
  state.options.baseUrlDocument = paramWidgetRaw('baseUrlDocument') || '';
  state.options.pageIdFormulairePublic = paramWidgetRaw('pageIdFormulairePublic') || '';
  state.options.pageIdEspaceStagiaire = paramWidgetRaw('pageIdEspaceStagiaire') || '';
  state.options.pageIdEnqueteSatisfaction = paramWidgetRaw('pageIdEnqueteSatisfaction') || '';
  // 61e échange :
  state.options.pageIdDonneesPersonnelles = paramWidgetRaw('pageIdDonneesPersonnelles') || '';
  updateFooterLienDonnees();
}

// 61e échange — peuple le lien « Données personnelles » du pied de page (hors de #main, voir
// gestion-stage-fpgc.html : jamais effacé par render()) à partir de pageIdDonneesPersonnelles. Tant
// que ce réglage n'est pas renseigné dans Parametres_widget (l'utilisateur doit d'abord héberger
// donnees-personnelles.html comme page Grist puis noter son numéro de page — voir
// checklist-mise-en-production.md), le lien reste affiché mais désactivé, avec une info-bulle
// explicative — même esprit que les avertissements « pas encore configuré » déjà en place ailleurs
// dans ce widget (ex. fc-setup-warning/sc-setup-warning).
function updateFooterLienDonnees() {
  // Défensif (62e échange, tour suivant) : ce pied de page est un simple confort d'affichage, jamais
  // sur le chemin critique du chargement des données. Un incident ici (DOM inattendu, etc.) ne doit
  // en aucun cas se propager et interrompre loadParametresWidgetIntoState()/resolveStage()/boot() —
  // voir processus-gestion-stage.md, 62e échange, tour suivant, pour le contexte de ce durcissement.
  try {
    const el = document.getElementById('footerLienDonnees');
    if (!el) return;
    const url = pageUrlFor(state.options.pageIdDonneesPersonnelles, '');
    if (url) {
      el.href = url;
      el.target = '_blank';
      el.rel = 'noopener';
      el.classList.remove('app-footer-link-disabled');
      el.removeAttribute('aria-disabled');
      el.removeAttribute('title');
    } else {
      el.removeAttribute('href');
      el.classList.add('app-footer-link-disabled');
      el.setAttribute('aria-disabled', 'true');
      el.title = 'Page non encore configurée — créer la page depuis l’administration (onglet Pages)';
    }
  } catch (err) {
    console.error('[Gestion de stage FPGC] mise à jour du lien "Données personnelles" du pied de page a échoué (sans incidence sur le reste du widget)', err);
  }
}

// Construit l'URL d'une page publique à partir de l'URL de base commune du document + son numéro de
// page (ex. baseUrlDocument="https://docs.getgrist.com/xxxxxxxx/Suivi-FPGC", pageId="7" ->
// ".../p/7") — évite de faire coller 3 fois la même URL complète (une par widget public), voir la
// note dans state.options. Repli sur legacyFullUrl (l'ancien réglage, une URL complète unique par
// widget) si baseUrlDocument ou pageId ne sont pas encore renseignés, pour ne pas casser un document
// déjà configuré à l'ancienne.
// 40e échange, tour suivant — cause réelle trouvée et corrigée du symptôme « toujours la première
// page accessible » (39e échange) : `baseUrlDocument` peut avoir été copié depuis un lien de partage
// Grist qui embarque des paramètres de suivi (ex. `?utm_id=share-doc`). Sans le nettoyage ci-dessous,
// ce `?...` restait accroché à la fin de `doc`, et `${doc}/p/${id}` produisait alors
// « ...circonscription?utm_id=share-doc/p/49 » : le segment `/p/49` finissait comme un morceau de la
// VALEUR du paramètre `utm_id` plutôt que comme un vrai segment de chemin — Grist ne voit alors aucune
// page demandée dans l'URL et affiche sa page par défaut, exactement le symptôme observé (confirmé
// par comparaison octet à octet avec un lien généré via `SELF_HYPERLINK(..., page=49)`, qui lui ne
// souffre pas du problème puisqu'il ne part pas de `baseUrlDocument`). Voir
// `processus-gestion-stage.md` (40e échange, tour suivant) pour le détail complet du diagnostic.
function pageUrlFor(pageId, legacyFullUrl) {
  const doc = (state.options.baseUrlDocument || '').trim().split('?')[0].split('#')[0].replace(/\/+$/, '');
  const id = (pageId || '').toString().trim();
  if (doc && id) return safeUrl(`${doc}/p/${id}`);
  return safeUrl(legacyFullUrl || '');
}

async function saveParametreWidget(cle, valeurStr) {
  // addRecord/updateRecord rechargent déjà Parametres_widget après écriture (voir plus haut).
  const existing = T('Parametres_widget').find((r) => r.Cle === cle);
  if (existing) await updateRecord('Parametres_widget', existing.id, { Valeur: valeurStr });
  else await addRecord('Parametres_widget', { Cle: cle, Valeur: valeurStr });
  loadParametresWidgetIntoState();
}

function T(tableId) { return (DB[tableId] && DB[tableId].rows) || []; }
function byId(tableId, id) { return DB[tableId] && DB[tableId].byId.get(id); }

async function addRecord(tableId, fields) {
  const res = await DocFPGC.applyUserActions([['AddRecord', physTable(tableId), null, fields]]);
  await loadTable(tableId);
  return res.retValues[0];
}

async function updateRecord(tableId, id, fields) {
  await DocFPGC.applyUserActions([['UpdateRecord', physTable(tableId), id, fields]]);
  await loadTable(tableId);
}

// One applyUserActions call carrying several AddRecord actions — same mechanism already
// proven for single-record creation (stage, logistique), just batched for a "saisie groupée".
// (Deliberately not BulkAddRecord: kept to the exact action shape already known to work.)
async function addRecords(tableId, fieldsArr) {
  const actions = fieldsArr.map((f) => ['AddRecord', physTable(tableId), null, f]);
  const res = await DocFPGC.applyUserActions(actions);
  await loadTable(tableId);
  return res.retValues;
}
