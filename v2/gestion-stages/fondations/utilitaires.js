/* Suivi FPGC v2 — gestion des stages : fondations/utilitaires.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Utilitaires                                                             */
/* ---------------------------------------------------------------------- */

function toEpoch(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d, 12, 0, 0) / 1000);
}

function fromEpochToDateInput(epoch) {
  if (epoch === null || epoch === undefined || epoch === false) return '';
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' });
  return fmt.format(new Date(epoch * 1000));
}

function fmtDateFr(epoch) {
  if (epoch === null || epoch === undefined || epoch === false) return '—';
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(epoch * 1000));
}

function parisDateParts(epoch) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: '2-digit' }).formatToParts(new Date(epoch * 1000));
  const get = (t) => parts.find((p) => p.type === t).value;
  return { day: get('day'), month: get('month'), year: get('year') };
}

function generateReference(academieCode, debutEpoch, niveauLabel) {
  const { day, month, year } = parisDateParts(debutEpoch);
  const cat = CATEGORY_CODE[niveauLabel] || '00';
  return `${academieCode}${day}${month}${cat}${year}`;
}

function decodeReferenceCategoryLabel(ref) {
  if (!ref || ref.length !== 10) return null;
  return CATEGORY_LABEL_BY_CODE[ref.slice(6, 8)] || null;
}

function euro(n) {
  if (n === null || n === undefined || n === '' || n === false || isNaN(n)) return '—';
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
}

function escapeHtml(s) {
  return String(s === null || s === undefined || s === false ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// FPGC-04 (audit sécurité) : allow-list de protocoles — rejette silencieusement toute URL dont le
// schéma n'est pas http: ou https: (ex. javascript:…) pour éviter l'injection XSS via href. Appliqué
// dans pageUrlFor() : un seul point de contrôle protège tous les sites d'utilisation en aval.
function safeUrl(url) {
  if (!url) return '';
  try {
    const u = new URL(url);
    return ['http:', 'https:'].includes(u.protocol) ? url : '';
  } catch (e) {
    return '';
  }
}

// FPGC-03 (audit sécurité) : allow-list stricte pour toute couleur réinjectée dans un attribut
// style/value — une couleur personnalisée (intervenantColors, persistée en option de widget) peut
// être modifiée hors de l'UI (API Grist directe) ; on ne fait donc jamais confiance à sa forme et
// on la rejette silencieusement (repli sur la couleur de hachage) si elle n'est pas un hex CSS pur.
const HEX_COLOR_RE = /^#(?:[0-9A-Fa-f]{3,4}|[0-9A-Fa-f]{6}|[0-9A-Fa-f]{8})$/;
function safeColor(c) {
  return typeof c === 'string' && HEX_COLOR_RE.test(c.trim()) ? c.trim() : null;
}

function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

// UUID v4 utilisé comme clé du lien public du formulaire de recrutement (voir
// renderConfigFormulaire/bindConfigFormulaire) — destiné à devenir une clé de type "Link Key" côté
// règles ACL Grist (user.LinkKey.UUID == rec.UUID, voir acl-academies.md) une fois cette
// configuration posée sur le document réel. crypto.randomUUID() est disponible dans l'environnement
// des widgets Grist (Chromium) ; repli manuel uniquement si un jour absent.
function generateUUID() {
  if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Une valeur de catégorie/académie sur un stage peut être soit l'id numérique d'une ligne de la
// table `Reference` (format écrit par ce widget), soit encore le texte libre historique porté par
// les stages importés depuis l'ancien BD_Stages2 (ex. "F1", "DIJON" — voir modele-de-donnees.md).
// Sans ce filet, un <select> dont aucune <option> ne porte "selected" affiche silencieusement sa
// première option (comportement par défaut du navigateur) au lieu de la vraie valeur enregistrée —
// c'est ce qui provoquait l'affichage figé de "F1"/"Aix-Marseille" à l'ouverture d'anciens stages.
// On accepte donc les deux formats à la LECTURE (par id, puis par libellé normalisé) ; l'écriture,
// elle, continue de toujours réenregistrer au nouveau format (id numérique), inchangé.
function matchReferenceRow(rows, value, labelField) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return rows.find((r) => r.id === value) || null;
  const target = normalize(String(value));
  if (!target) return null;
  return rows.find((r) => normalize(String(r[labelField] || '')) === target) || null;
}

// Raccourcis pour le cas le plus fréquent : résoudre le niveau/l'académie d'un stage (objet
// BD_Stages2 complet), quel que soit le format sous lequel le champ est effectivement stocké.
function stageNiveauRow(stage) { return matchReferenceRow(niveauRows(), stage && stage.Niveau_du_stage, 'Niveau_du_stage'); }
function stageAcademieRow(stage) { return matchReferenceRow(academieRows(), stage && stage.Academie_de_formation, 'Academie'); }

function numOrNull(id) {
  const v = document.getElementById(id).value;
  return v === '' ? null : Number(v);
}

function academieRows() { return T('Reference').filter((r) => r.Academie); }
function niveauRows() { return T('Reference').filter((r) => r.Niveau_du_stage); }
function refRow(id) { return byId('Reference', id); }
