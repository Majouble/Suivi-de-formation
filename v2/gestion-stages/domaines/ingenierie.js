/* Suivi FPGC v2 — gestion des stages : domaines/ingenierie.js. Fichier issu du découpage de gestion-stage-fpgc.js (v1) ; les
   fichiers du widget forment un seul script (chargés dans l'ordre de index.html, noms partagés). */
/* ---------------------------------------------------------------------- */
/* Onglet 3 — Ingénierie pédagogique                                       */
/* ---------------------------------------------------------------------- */

function intervenantsForStage(stageId) { return T('Intervenants_du_stage').filter((i) => i.Stage === stageId); }
function planningForStage(stageId) { return T('Planning_du_stage').filter((p) => p.Stage === stageId); }

// Avertissement affiché sous le champ « Sous-groupe » des 3 formulaires de créneau (édition,
// création par clic, ajout sans glisser-déposer) tant que la colonne Planning_du_stage.Sous_groupe
// n'a pas été créée sur le document réel — voir hasColumn(). Le champ reste utilisable (la liste
// des sous-groupes elle-même vient de grist.setOption, pas de cette colonne), mais la valeur
// choisie n'est alors pas enregistrée : mieux vaut le dire explicitement que de laisser croire
// que l'affectation a fonctionné.
function sousGroupeColonneManquanteHtml() {
  return hasColumn('Planning_du_stage', 'Sous_groupe') ? '' : (
    '<p class="field-help" style="color:var(--warn);">Colonne « Sous_groupe » pas encore créée sur '
    + '<code>Planning_du_stage</code> dans ce document — le sous-groupe choisi ici ne sera pas '
    + 'enregistré tant qu\'elle n\'existe pas (type Texte, voir checklist-mise-en-production.md).</p>'
  );
}

function slotsOverlap(startA, durA, startB, durB) {
  const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
  const aStart = toMin(startA), aEnd = aStart + Number(durA || 0);
  const bStart = toMin(startB), bEnd = bStart + Number(durB || 0);
  return aStart < bEnd && bStart < aEnd;
}

// Détection de chevauchement centralisée (FR-008 : "détection/refus de chevauchement limité à une
// même ressource — formateur, intervenant, ou sous-groupe"). Une ressource ne peut être engagée
// que sur un seul créneau à la fois pour un même stage/jour ; on vérifie donc l'intervenant ET le
// sous-groupe indépendamment (un créneau peut avoir l'un, l'autre, les deux, ou aucun). Utilisée
// par les deux modales (édition/création), le formulaire d'ajout sans glisser-déposer, le
// déplacement à la souris et le déplacement au clavier — un seul endroit à faire évoluer si la
// règle change, plutôt que cinq copies divergentes.
// Renvoie le libellé de la ressource en conflit ('formateur/intervenant' ou 'sous-groupe'), ou
// null si aucun chevauchement.
function planningConflict(stage, { excludeId, intervenantId, sousGroupe, dayEpoch, heure, duree }) {
  const others = planningForStage(stage.id).filter((o) => o.id !== excludeId && o.Jour === dayEpoch);
  if (intervenantId && others.some((o) => o.Intervenant === intervenantId && slotsOverlap(o.Heure_de_debut, o.Duree, heure, duree))) {
    return 'formateur/intervenant';
  }
  if (sousGroupe && others.some((o) => o.Sous_groupe === sousGroupe && slotsOverlap(o.Heure_de_debut, o.Duree, heure, duree))) {
    return 'sous-groupe';
  }
  return null;
}

/* -- Bibliothèque de modules ------------------------------------------- */

// La colonne Niveau de Modules_de_formation peut être un simple Texte ("F1", si la table a été
// recréée par import Excel) ou une vraie Référence vers la table Reference (comme dans le fichier
// .grist livré) — on compare toujours par le libellé (ex. "F1") pour rester compatible avec les deux.
function moduleNiveauLabel(m) {
  if (typeof m.Niveau === 'number' && m.Niveau) {
    const r = refRow(m.Niveau);
    return r ? r.Niveau_du_stage : null;
  }
  return m.Niveau || null;
}

function modulesForNiveau(niveauId) {
  const stageNiveau = matchReferenceRow(niveauRows(), niveauId, 'Niveau_du_stage');
  const label = stageNiveau ? stageNiveau.Niveau_du_stage : null;
  if (!label) return [];
  // Comparaison normalisée (accents/casse/espaces) : la bibliothèque peut avoir été saisie ou
  // réimportée avec une graphie légèrement différente (ex. "f1 " au lieu de "F1").
  const target = normalize(label);
  return T('Modules_de_formation').filter((m) => normalize(moduleNiveauLabel(m)) === target).slice().sort((a, b) => (a.Ordre || 0) - (b.Ordre || 0));
}

function moduleDuration(mod) {
  // Durée unique pour tous les publics — on retient la durée "cadres intermédiaires".
  return mod.Duree_minutes_cadres || mod.Duree_minutes_directeurs || 30;
}

// Détecte comment la colonne Niveau de Modules_de_formation est effectivement représentée dans
// le document courant (Texte libre "F1" ou Référence numérique vers la table Reference), pour
// écrire les nouveaux modules créés depuis le widget dans le même format que les existants.
function moduleNiveauRepresentation() {
  const sample = T('Modules_de_formation').find((m) => m.Niveau !== null && m.Niveau !== undefined && m.Niveau !== '');
  return (sample && typeof sample.Niveau === 'number') ? 'ref' : 'text';
}

function niveauValueForModuleWrite(niveauId) {
  const row = matchReferenceRow(niveauRows(), niveauId, 'Niveau_du_stage');
  if (!row) return null;
  // On écrit toujours l'id résolu (row.id), pas niveauId tel quel — au cas où niveauId aurait été
  // fourni au format texte historique d'un stage importé (voir matchReferenceRow ci-dessus).
  return moduleNiveauRepresentation() === 'ref' ? row.id : row.Niveau_du_stage;
}

// Seuls les modules Obligatoires sont affichés dans la palette (glisser-déposer) : les
// Complémentaires ne s'affichent plus en permanence, ils apparaissent en autocomplétion au moment
// de créer un créneau par clic sur le planning (voir openPlanningCreateModal ci-dessous).
function renderModulePalette(stage) {
  const modules = modulesForNiveau(stage.Niveau_du_stage).filter((m) => m.Type === 'Obligatoire');
  if (!modules.length) {
    const stageNiveau = stageNiveauRow(stage);
    const label = stageNiveau ? stageNiveau.Niveau_du_stage : null;
    const present = Array.from(new Set(T('Modules_de_formation').map(moduleNiveauLabel).filter(Boolean)));
    const detail = present.length
      ? `Niveaux actuellement présents dans Modules_de_formation : ${present.map((p) => escapeHtml(p)).join(', ')}.`
      : 'La table Modules_de_formation semble vide, ou sa colonne Niveau est vide sur toutes les lignes.';
    return `<p class="empty-state">Aucun module obligatoire dans la bibliothèque pour le niveau « ${escapeHtml(label || '—')} ». ${detail} Cliquez directement sur un créneau du planning pour créer un module complémentaire.</p>`;
  }
  const itemHtml = (m) => {
    const d = moduleDuration(m) ? (Math.round((moduleDuration(m) / 60) * 10) / 10) + 'h' : '—';
    return `<div class="pg-palette-item" draggable="true" data-module-id="${m.id}">
      <span class="pg-item-title">${escapeHtml(m.Titre)}</span>
      <span class="pg-item-meta">${d}${m.Jour_indicatif ? ' · jour ' + m.Jour_indicatif : ''}</span>
    </div>`;
  };
  return modules.map(itemHtml).join('');
}

// Ajoute un nouveau module Complémentaire à la bibliothèque si son titre (normalisé) ne
// correspond à aucun module déjà connu pour ce niveau — appelé depuis la création de créneau par
// clic sur le planning, qui remplace désormais l'ancien formulaire dédié "Ajouter un module à la
// bibliothèque".
async function ensureComplementaryModuleInLibrary(stage, titre, duree) {
  const niveauId = stage.Niveau_du_stage;
  if (!niveauId || !titre) return;
  const niveauRow = stageNiveauRow(stage);
  if (!niveauRow) return;
  const target = normalize(titre);
  const existingForNiveau = T('Modules_de_formation').filter((m) => normalize(moduleNiveauLabel(m)) === normalize(niveauRow.Niveau_du_stage));
  if (existingForNiveau.some((m) => normalize(m.Titre) === target)) return; // déjà dans la bibliothèque
  const ordre = existingForNiveau.length ? Math.max(...existingForNiveau.map((m) => m.Ordre || 0)) + 1 : 1;
  try {
    await addRecord('Modules_de_formation', {
      Titre: titre, Niveau: niveauValueForModuleWrite(niveauId), Type: 'Complémentaire',
      Jour_indicatif: null, Demi_journee: '', Duree_minutes_cadres: duree, Description: '', Ordre: ordre,
    });
  } catch (err) { flashError('Erreur (ajout à la bibliothèque de modules)', err); }
}

/* -- Grille visuelle jour / créneau ------------------------------------- */

function computeStageDays(stage) {
  const days = [];
  if (!stage.Date_de_debut_de_session || !stage.Date_de_fin_de_session) return days;
  let cursor = stage.Date_de_debut_de_session;
  let guard = 0;
  while (cursor <= stage.Date_de_fin_de_session && guard < 60) { days.push(cursor); cursor += 86400; guard++; }
  return days;
}

function slotIndexFromTime(hhmm) {
  const [h, m] = (hhmm || '08:00').split(':').map(Number);
  return (h - PLANNING_START_HOUR) * (60 / PLANNING_SLOT_MINUTES) + (m / PLANNING_SLOT_MINUTES);
}

function timeFromSlotIndex(idx) {
  const totalMin = idx * PLANNING_SLOT_MINUTES;
  const h = PLANNING_START_HOUR + Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

function spanFromDuration(mins) { return Math.max(1, Math.ceil((mins || PLANNING_SLOT_MINUTES) / PLANNING_SLOT_MINUTES)); }

/* -- Code couleur des blocs de planning ---------------------------------- */
// Par modalité : couleur dérivée par hachage (palette fixe), pas de réglage utilisateur demandé.
// Par intervenant : couleur choisie explicitement par l'utilisateur (formulaire "Modifier le
// créneau"), persistée en option de widget (intervenantColors) pour être garantie distincte d'un
// intervenant à l'autre — le hachage seul pouvait donner la même couleur à deux personnes
// différentes (10 couleurs fixes, modulo). Tant qu'aucune couleur n'a été choisie pour un
// intervenant, on retombe sur le hachage de son nom pour ne pas laisser un bloc sans couleur.
const PLANNING_COLORS = ['#0063cb', '#00825b', '#c8394b', '#8d5b00', '#6a3d9a', '#2f7a78', '#b5581f', '#3f5b7a', '#a13a7c', '#4c6b2f'];
function hashString(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }
function colorForKey(key) { if (!key) return null; return PLANNING_COLORS[hashString(String(key)) % PLANNING_COLORS.length]; }

function colorForIntervenant(intervId, intervNom) {
  // v2 : couleur rangée dans la colonne Couleur de l'intervenant (lisible de toutes les pages) ; repli sur l'ancienne
  // option de widget (v1) tant que la couleur n'a pas été réenregistrée
  const interv = byId('Intervenants_du_stage', intervId);
  const custom = (interv && interv.Couleur) || (state.options.intervenantColors && state.options.intervenantColors[intervId]);
  return safeColor(custom) || colorForKey(intervNom);
}

async function setIntervenantColor(intervId, color) {
  state.options.intervenantColors = { ...state.options.intervenantColors, [intervId]: color };
  await updateRecord('Intervenants_du_stage', intervId, { Couleur: color });
}

function blockColor(p, interv) {
  if (state.planningColorBy === 'modalite') return p.Modalite ? colorForKey(p.Modalite) : null;
  if (state.planningColorBy === 'sous_groupe') return p.Sous_groupe ? colorForKey(p.Sous_groupe) : null;
  return interv ? colorForIntervenant(interv.id, interv.Nom) : null;
}

// Affecte à chaque créneau une "lane" (colonne) et un laneCount — mais le laneCount est calculé
// par groupe de créneaux qui se chevauchent réellement entre eux (composante connexe), pas pour
// la journée entière : sans ça, un seul chevauchement à 9h rétrécissait à tort TOUS les créneaux
// de la journée, y compris un créneau isolé à 15h qui n'en avait pas besoin.
function assignLanes(items) {
  const sorted = items.slice().sort((a, b) => a.start - b.start);
  let cluster = [];
  let clusterEnd = -Infinity;
  const clusters = [];
  sorted.forEach((it) => {
    if (cluster.length && it.start >= clusterEnd) {
      clusters.push(cluster);
      cluster = [];
      clusterEnd = -Infinity;
    }
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.start + it.span);
  });
  if (cluster.length) clusters.push(cluster);

  clusters.forEach((clusterItems) => {
    const laneEnds = [];
    clusterItems.forEach((it) => {
      let lane = laneEnds.findIndex((end) => end <= it.start);
      if (lane === -1) { lane = laneEnds.length; laneEnds.push(0); }
      laneEnds[lane] = it.start + it.span;
      it.lane = lane;
    });
    const laneCount = laneEnds.length || 1;
    clusterItems.forEach((it) => { it.laneCount = laneCount; });
  });
}

function renderPlanningGrid(stage) {
  const days = computeStageDays(stage);
  if (!days.length) return '<p class="empty-state">Renseignez les dates de début et de fin du stage (onglet Préparation logistique) pour afficher la grille.</p>';
  const planning = planningForStage(stage.id);

  const gutterRows = Array.from({ length: PLANNING_SLOT_COUNT }, (_, i) => `<div class="pg-gutter-row">${i % 2 === 0 ? timeFromSlotIndex(i) : ''}</div>`).join('');

  const dayColumns = days.map((dayEpoch) => {
    const dayLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(dayEpoch * 1000));
    const dayLabelLong = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: '2-digit', month: 'long' }).format(new Date(dayEpoch * 1000));
    const items = planning.filter((p) => p.Jour === dayEpoch).map((p) => ({ id: p.id, start: slotIndexFromTime(p.Heure_de_debut), span: spanFromDuration(p.Duree), data: p }));
    assignLanes(items);
    const slotRows = Array.from({ length: PLANNING_SLOT_COUNT }, (_, i) => `<div class="pg-slot-row" data-day="${dayEpoch}" data-slot="${i}"></div>`).join('');
    const blocks = items.map((it) => {
      const p = it.data;
      const interv = byId('Intervenants_du_stage', p.Intervenant);
      const top = it.start * PLANNING_ROW_PX;
      const height = it.span * PLANNING_ROW_PX - 2;
      const left = (it.lane / it.laneCount) * 100;
      const width = (1 / it.laneCount) * 100;
      const color = blockColor(p, interv);
      const colorClass = color ? 'pg-block-colored' : '';
      const colorStyle = color ? `--block-color: ${color};` : '';
      const metaParts = [p.Heure_de_debut || '', `${p.Duree || 0} min`, interv ? interv.Nom : 'non assigné'];
      if (p.Sous_groupe) metaParts.push('sous-groupe ' + p.Sous_groupe);
      // tabindex/role/aria-label + gestion clavier (voir bindIngenierie) : déplacement du créneau
      // aux flèches, ouverture de la modale d'édition à Entrée/Espace — pendant du glisser-déposer
      // souris ci-dessus pour rester conforme à FR-008 ("glisser-déposer à la souris ET au
      // clavier") sans dupliquer un second mode d'édition séparé.
      const ariaLabel = `${p.Titre || '(sans titre)'}, ${dayLabelLong}, ${p.Heure_de_debut || ''}, ${p.Duree || 0} minutes, ${interv ? interv.Nom : 'non assigné'}${p.Sous_groupe ? ', sous-groupe ' + p.Sous_groupe : ''}. Flèches pour déplacer, Maj+flèches pour redimensionner, Entrée pour modifier.`;
      // .pg-resize-handle : poignée de redimensionnement en bas du bloc (voir bindIngenierie) —
      // `draggable="false"` explicite pour empêcher le glisser-déposer natif du bloc parent
      // (draggable="true") de se déclencher depuis cette poignée ; le pointerdown associé appelle
      // aussi stopPropagation/preventDefault par sécurité, certains navigateurs déclenchant encore
      // un dragstart natif sur un descendant sans cet attribut explicite.
      return `<div class="pg-block ${interv ? '' : 'pg-unassigned'} ${colorClass}" draggable="true" tabindex="0" role="button" aria-label="${escapeHtml(ariaLabel)}" data-planning-id="${p.id}" style="top:${top}px; height:${height}px; left:${left}%; width:calc(${width}% - 2px); ${colorStyle}">
        <span class="pg-block-title">${escapeHtml(p.Titre || '(sans titre)')}</span>
        <span class="pg-block-meta">${escapeHtml(metaParts.join(' · '))}</span>
        <span class="pg-resize-handle" draggable="false" title="Étendre/réduire (pas de 30 min)"></span>
      </div>`;
    }).join('');
    return `<div class="pg-day">
      <div class="pg-day-head">${escapeHtml(dayLabel)}</div>
      <div class="pg-day-body" data-day="${dayEpoch}" style="height:${PLANNING_SLOT_COUNT * PLANNING_ROW_PX}px;">${slotRows}${blocks}</div>
    </div>`;
  }).join('');

  return `<div class="pg-grid-scroll"><div class="pg-wrap">
    <div class="pg-gutter"><div class="pg-gutter-head"></div>${gutterRows}</div>
    ${dayColumns}
  </div></div>`;
}

function renderPlanningLegend(stage) {
  const planning = planningForStage(stage.id);
  const items = new Map(); // libellé -> couleur
  planning.forEach((p) => {
    if (state.planningColorBy === 'modalite') {
      if (p.Modalite) items.set(p.Modalite, colorForKey(p.Modalite));
      return;
    }
    if (state.planningColorBy === 'sous_groupe') {
      if (p.Sous_groupe) items.set(p.Sous_groupe, colorForKey(p.Sous_groupe));
      return;
    }
    const interv = byId('Intervenants_du_stage', p.Intervenant);
    if (interv) items.set(interv.Nom, colorForIntervenant(interv.id, interv.Nom));
  });
  if (!items.size) return '<p class="empty-state">Aucun créneau coloré pour l\'instant.</p>';
  return `<div class="pg-legend">${Array.from(items.entries()).sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([k, c]) => `<span class="pg-legend-item"><span class="pg-legend-swatch" style="background:${c};"></span>${escapeHtml(k)}</span>`).join('')}</div>`;
}

/* -- Indicateurs de volume horaire --------------------------------------- */

function renderPlanningIndicators(stage) {
  const planning = planningForStage(stage.id);
  const totalMin = planning.reduce((s, p) => s + (Number(p.Duree) || 0), 0);
  const byInterv = {};
  planning.forEach((p) => {
    if (!p.Intervenant) return;
    byInterv[p.Intervenant] = (byInterv[p.Intervenant] || 0) + (Number(p.Duree) || 0);
  });
  const rows = Object.entries(byInterv).map(([id, min]) => {
    const interv = byId('Intervenants_du_stage', Number(id));
    return { nom: interv ? interv.Nom : '—', type: interv ? interv.Type : '', min };
  }).sort((a, b) => b.min - a.min);
  const externeMin = rows.filter((r) => r.type === 'Intervenant').reduce((s, r) => s + r.min, 0);
  const pctExterne = totalMin ? Math.round((100 * externeMin) / totalMin) : null;
  const assigneMin = rows.reduce((s, r) => s + r.min, 0);
  const nonAssigneMin = totalMin - assigneMin;

  const rowsHtml = rows.length ? rows.map((r) => `<tr><td>${escapeHtml(r.nom)}</td><td>${escapeHtml(r.type || '')}</td><td>${(r.min / 60).toFixed(1)} h</td></tr>`).join('') : '<tr><td colspan="3" class="empty-state">Aucun créneau assigné à un formateur/intervenant.</td></tr>';

  return `
    <div class="grid-3" style="margin-bottom:12px;">
      <div class="stat-tile"><span class="stat-value">${(totalMin / 60).toFixed(1)} h</span><span class="stat-label">Volume horaire total</span></div>
      <div class="stat-tile"><span class="stat-value">${pctExterne !== null ? pctExterne + ' %' : '—'}</span><span class="stat-label">Part assurée par des intervenants externes</span></div>
      <div class="stat-tile"><span class="stat-value">${(nonAssigneMin / 60).toFixed(1)} h</span><span class="stat-label">Volume non assigné</span></div>
    </div>
    <table class="data-table"><thead><tr><th>Formateur / intervenant</th><th>Type</th><th>Volume horaire</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  `;
}

/* -- Conformité du planning aux modules obligatoires --------------------- */
// Comparaison par titre normalisé (le planning ne référence pas directement un id de module,
// son Titre est recopié depuis la bibliothèque au moment du dépôt) — c'est donc la correspondance
// la plus robuste disponible sans changer le schéma de Planning_du_stage.

function renderConformitePlanning(stage) {
  const modules = modulesForNiveau(stage.Niveau_du_stage);
  const obligatoires = modules.filter((m) => m.Type === 'Obligatoire');
  if (!obligatoires.length) return '<p class="empty-state">Aucun module obligatoire défini pour ce niveau dans la bibliothèque (Modules_de_formation).</p>';
  const planningTitres = new Set(planningForStage(stage.id).map((p) => normalize(p.Titre)));
  const rows = obligatoires.slice().sort((a, b) => (a.Ordre || 0) - (b.Ordre || 0)).map((m) => {
    const present = planningTitres.has(normalize(m.Titre));
    return { titre: m.Titre, present };
  });
  const manquants = rows.filter((r) => !r.present);
  const badge = manquants.length ? `<span class="badge badge-nonretenu">⚠️ ${manquants.length} module(s) obligatoire(s) manquant(s)</span>` : `<span class="badge badge-forme">✅ Tous les modules obligatoires sont planifiés</span>`;
  const rowsHtml = rows.map((r) => `<tr><td>${r.present ? '✅' : '⛔'}</td><td>${escapeHtml(r.titre)}</td></tr>`).join('');
  return `
    <p class="section-sub">${badge}</p>
    <table class="data-table"><thead><tr><th></th><th>Module obligatoire</th></tr></thead><tbody>${rowsHtml}</tbody></table>
  `;
}

function openPlanningBlockModal(planningId, stage) {
  const p = byId('Planning_du_stage', planningId);
  if (!p) return;
  const intervenants = intervenantsForStage(stage.id);
  const intervOptions = intervenants.map((i) => `<option value="${i.id}" ${p.Intervenant === i.id ? 'selected' : ''}>${escapeHtml(i.Nom)} (${escapeHtml(i.Type || '')})</option>`).join('');
  const currentInterv = byId('Intervenants_du_stage', p.Intervenant);
  const currentColor = currentInterv ? colorForIntervenant(currentInterv.id, currentInterv.Nom) : '#0063cb';
  const groupOptions = groupsForStage(stage).map((g) => `<option value="${escapeHtml(g)}" ${p.Sous_groupe === g ? 'selected' : ''}>${escapeHtml(g)}</option>`).join('');
  const modal = openModal(`
    <h2>Modifier le créneau</h2>
    <div class="field"><label for="pbTitre">Titre</label><input type="text" id="pbTitre" value="${escapeHtml(p.Titre || '')}"></div>
    <div class="grid-2">
      <div class="field"><label for="pbHeure">Heure de début</label><input type="time" id="pbHeure" min="08:00" max="19:30" step="1800" value="${escapeHtml(p.Heure_de_debut || '')}"></div>
      <div class="field"><label for="pbDuree">Durée (min)</label><input type="number" id="pbDuree" min="30" step="30" value="${escapeHtml(p.Duree || 30)}"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="pbIntervenant">Formateur / intervenant</label><select id="pbIntervenant"><option value="">— Non assigné —</option>${intervOptions}</select></div>
      <div class="field" id="pbColorField" ${p.Intervenant ? '' : 'hidden'}><label for="pbColor">Couleur de cet intervenant</label><input type="color" id="pbColor" value="${currentColor}"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="pbModalite">Modalité</label><input type="text" id="pbModalite" value="${escapeHtml(p.Modalite || '')}" placeholder="Présentiel, distanciel…"></div>
      <div class="field"><label for="pbSousGroupe">Sous-groupe</label><select id="pbSousGroupe"><option value="">— Aucun —</option>${groupOptions}</select>${sousGroupeColonneManquanteHtml()}</div>
    </div>
    <p class="field-help">La couleur est associée à l'intervenant (pas au créneau) : la changer ici met à jour tous ses créneaux sur ce planning. Le sous-groupe ne peut lui non plus être engagé que sur un seul créneau à la fois (ex. ateliers tournants) : un chevauchement est refusé comme pour un formateur.</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-danger" id="pbDelete">Supprimer</button>
      <button type="button" class="btn btn-secondary" id="pbCancel">Annuler</button>
      <button type="button" class="btn btn-primary" id="pbSave">Enregistrer</button>
    </div>
  `);
  modal.querySelector('#pbCancel').addEventListener('click', closeModal);
  modal.querySelector('#pbIntervenant').addEventListener('change', (e) => {
    const id = Number(e.target.value || 0) || null;
    const field = modal.querySelector('#pbColorField');
    const interv = id ? byId('Intervenants_du_stage', id) : null;
    if (interv) {
      field.hidden = false;
      modal.querySelector('#pbColor').value = colorForIntervenant(interv.id, interv.Nom);
    } else {
      field.hidden = true;
    }
  });
  modal.querySelector('#pbDelete').addEventListener('click', async () => {
    if (!window.confirm('Supprimer ce créneau ?')) return;
    try {
      await DocFPGC.applyUserActions([['RemoveRecord', physTable('Planning_du_stage'), planningId]]);
      await loadTable('Planning_du_stage');
      closeModal(); showFlash('Créneau supprimé.', 'ok'); render();
    } catch (err) { flashError('Erreur', err); }
  });
  modal.querySelector('#pbSave').addEventListener('click', async () => {
    const heure = modal.querySelector('#pbHeure').value;
    const duree = Number(modal.querySelector('#pbDuree').value || 0);
    const intervenantId = Number(modal.querySelector('#pbIntervenant').value || 0) || null;
    const sousGroupe = modal.querySelector('#pbSousGroupe').value;
    if (!heure || !duree) { showFlash('Heure et durée sont requises.', 'error'); return; }
    const conflict = planningConflict(stage, { excludeId: planningId, intervenantId, sousGroupe, dayEpoch: p.Jour, heure, duree });
    if (conflict) { showFlash(`Ce ${conflict} est déjà engagé sur un créneau qui chevauche celui-ci.`, 'error'); return; }
    try {
      if (intervenantId) {
        const chosenColor = modal.querySelector('#pbColor').value;
        await setIntervenantColor(intervenantId, chosenColor);
      }
      const champsPb = {
        Titre: modal.querySelector('#pbTitre').value.trim(), Heure_de_debut: heure, Duree: duree,
        Intervenant: intervenantId, Modalite: modal.querySelector('#pbModalite').value.trim(),
      };
      // Voir hasColumn() : Sous_groupe reste omis tant que la colonne n'existe pas sur le document
      // réel, plutôt que de faire échouer toute la sauvegarde du créneau avec un KeyError Grist.
      if (hasColumn('Planning_du_stage', 'Sous_groupe')) champsPb.Sous_groupe = sousGroupe;
      await updateRecord('Planning_du_stage', planningId, champsPb);
      closeModal(); showFlash('Créneau mis à jour.', 'ok'); render();
    } catch (err) { flashError('Erreur', err); }
  });
}

// Créer un créneau en cliquant directement sur une case vide du planning (jour/heure déjà
// déduits de l'endroit cliqué). Remplace l'ancien formulaire séparé "Ajouter un module à la
// bibliothèque" : le champ Titre propose en autocomplétion les modules complémentaires déjà
// connus pour ce niveau (les Obligatoires restent accessibles par glisser-déposer depuis la
// palette) ; un titre inédit est automatiquement ajouté à la bibliothèque comme nouveau module
// complémentaire réutilisable pour de futurs stages du même niveau.
function openPlanningCreateModal(stage, dayEpoch, heure) {
  const intervenants = intervenantsForStage(stage.id);
  const intervOptions = intervenants.map((i) => `<option value="${i.id}">${escapeHtml(i.Nom)} (${escapeHtml(i.Type || '')})</option>`).join('');
  const complementaires = modulesForNiveau(stage.Niveau_du_stage).filter((m) => m.Type !== 'Obligatoire');
  const datalistOptions = complementaires.map((m) => `<option value="${escapeHtml(m.Titre)}">`).join('');
  const dayLabel = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(dayEpoch * 1000));
  const modal = openModal(`
    <h2>Ajouter un créneau</h2>
    <p class="section-sub">${escapeHtml(dayLabel)}, ${escapeHtml(heure)}. Modifiable ci-dessous si besoin.</p>
    <div class="field">
      <label for="plcTitre">Titre</label>
      <input type="text" id="plcTitre" list="plcModulesList" placeholder="Nom du module…">
      <datalist id="plcModulesList">${datalistOptions}</datalist>
    </div>
    <div class="grid-2">
      <div class="field"><label for="plcHeure">Heure de début</label><input type="time" id="plcHeure" min="08:00" max="19:30" step="1800" value="${escapeHtml(heure)}"></div>
      <div class="field"><label for="plcDuree">Durée (min)</label><input type="number" id="plcDuree" min="30" step="30" value="30"></div>
    </div>
    <div class="grid-2">
      <div class="field"><label for="plcIntervenant">Formateur / intervenant</label><select id="plcIntervenant"><option value="">— Non assigné —</option>${intervOptions}</select></div>
      <div class="field"><label for="plcSousGroupe">Sous-groupe</label><select id="plcSousGroupe"><option value="">— Aucun —</option>${groupsForStage(stage).map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('')}</select>${sousGroupeColonneManquanteHtml()}</div>
    </div>
    <div class="field"><label for="plcModalite">Modalité</label><input type="text" id="plcModalite" placeholder="Présentiel, distanciel…"></div>
    <p class="field-help">${complementaires.length ? 'Tapez le titre d\'un module complémentaire existant pour reprendre sa durée, ou un nouveau titre pour l\'ajouter à la bibliothèque.' : 'Aucun module complémentaire connu pour ce niveau pour l\'instant — le titre saisi sera ajouté à la bibliothèque.'}</p>
    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="plcCancel">Annuler</button>
      <button type="button" class="btn btn-primary" id="plcSave">Créer le créneau</button>
    </div>
  `);
  modal.querySelector('#plcCancel').addEventListener('click', closeModal);
  modal.querySelector('#plcTitre').addEventListener('change', (e) => {
    const target = normalize(e.target.value.trim());
    const match = complementaires.find((m) => normalize(m.Titre) === target);
    if (match) modal.querySelector('#plcDuree').value = moduleDuration(match);
  });
  modal.querySelector('#plcSave').addEventListener('click', async () => {
    const titre = modal.querySelector('#plcTitre').value.trim();
    const heureSaisie = modal.querySelector('#plcHeure').value;
    const duree = Number(modal.querySelector('#plcDuree').value || 0);
    const intervenantId = Number(modal.querySelector('#plcIntervenant').value || 0) || null;
    const sousGroupe = modal.querySelector('#plcSousGroupe').value;
    const modalite = modal.querySelector('#plcModalite').value.trim();
    if (!titre || !heureSaisie || !duree) { showFlash('Titre, heure et durée sont requis.', 'error'); return; }
    const conflict = planningConflict(stage, { excludeId: null, intervenantId, sousGroupe, dayEpoch, heure: heureSaisie, duree });
    if (conflict) { showFlash(`Ce ${conflict} est déjà engagé sur un créneau qui chevauche celui-ci.`, 'error'); return; }
    try {
      const champsPlc = { Stage: stage.id, Jour: dayEpoch, Heure_de_debut: heureSaisie, Duree: duree, Titre: titre, Modalite: modalite, Intervenant: intervenantId };
      // Voir hasColumn() : Sous_groupe reste omis tant que la colonne n'existe pas sur le document réel.
      if (hasColumn('Planning_du_stage', 'Sous_groupe')) champsPlc.Sous_groupe = sousGroupe;
      await addRecord('Planning_du_stage', champsPlc);
      await ensureComplementaryModuleInLibrary(stage, titre, duree);
      closeModal(); showFlash('Créneau créé.', 'ok'); render();
    } catch (err) { flashError('Erreur', err); }
  });
}

/* -- Sous-groupes pédagogiques ------------------------------------------ */
// Les sous-groupes sont des étiquettes libres, créées indépendamment de toute affectation,
// et stockées dans une option de widget (sousGroupesParStage: { [stageId]: [nom, ...] }) plutôt
// que dans une table Grist — pas de nouvelle table à risquer côté .grist pour un simple registre
// de noms. L'affectation elle-même (Sous_groupe sur Intervenants_du_stage / Candidats_du_stage)
// se fait par glisser-déposer une fois le groupe créé.

// v2 : sous-groupes d'un stage rangés dans la colonne Sous_groupes du stage (JSON), lisible de toutes les pages et
// de tous les comptes de l'académie ; repli sur l'ancienne option de widget (v1) tant qu'ils n'ont pas été modifiés
function groupsForStage(stage) {
  if (stage && stage.Sous_groupes) {
    try { const l = JSON.parse(stage.Sous_groupes); if (Array.isArray(l)) return l; } catch (err) { /* valeur illisible : repli */ }
  }
  return state.options.sousGroupesParStage[stage.id] || [];
}

async function enregistrerSousGroupes(stage, liste) {
  state.options.sousGroupesParStage = { ...state.options.sousGroupesParStage, [stage.id]: liste };
  await updateRecord('BD_Stages2', stage.id, { Sous_groupes: JSON.stringify(liste) });
  stage.Sous_groupes = JSON.stringify(liste);
}

async function createSousGroupe(stage, name) {
  const list = groupsForStage(stage);
  if (list.includes(name)) { showFlash('Ce sous-groupe existe déjà.', 'error'); return; }
  await enregistrerSousGroupes(stage, [...list, name]);
  showFlash('Sous-groupe « ' + name + ' » créé — affectez des formateurs/stagiaires par glisser-déposer.', 'ok');
  render();
}

async function deleteSousGroupe(stage, name) {
  await enregistrerSousGroupes(stage, groupsForStage(stage).filter((g) => g !== name));
  const actions = [];
  intervenantsForStage(stage.id).filter((i) => i.Sous_groupe === name).forEach((i) => actions.push(['UpdateRecord', physTable('Intervenants_du_stage'), i.id, { Sous_groupe: '' }]));
  candidatesForStage(stage.id).filter((c) => c.Sous_groupe === name).forEach((c) => actions.push(['UpdateRecord', physTable('Candidats_du_stage'), c.id, { Sous_groupe: '' }]));
  try {
    if (actions.length) { await DocFPGC.applyUserActions(actions); await loadTable('Intervenants_du_stage'); await loadTable('Candidats_du_stage'); }
    showFlash('Sous-groupe supprimé, membres désaffectés.', 'ok');
  } catch (err) { flashError('Erreur', err); }
  render();
}

// Fenêtre contextuelle d'ajout de stagiaires à un sous-groupe, ouverte au clic sur le bouton
// "+ Stagiaires" du groupe — deux façons d'ajouter, au choix : cocher dans un tableau des
// stagiaires validés non encore affectés à ce groupe, ou taper un nom avec autocomplétion
// (datalist) puis valider (Entrée ou bouton), qui affecte le premier stagiaire correspondant.
function openSousGroupeModal(stage, groupName) {
  const valides = candidatesForStage(stage.id).filter((c) => c.Statut === 'Stagiaire' || c.Statut === 'Formé');
  const inGroup = valides.filter((c) => c.Sous_groupe === groupName).sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr'));
  const available = valides.filter((c) => c.Sous_groupe !== groupName).sort((a, b) => (a.Nom || '').localeCompare(b.Nom || '', 'fr'));

  const fonctionOf = (c) => [c.Grade_long, c.Discipline_d_exercice].filter(Boolean).join(' — ');
  const currentHtml = inGroup.length
    ? inGroup.map((c) => `<span class="sg-chip sg-chip-stagiaire" data-tt-nom="${escapeHtml(c.Nom + ' ' + c.Prenom)}" data-tt-academie="${escapeHtml(c.Academie_d_affectation || '')}" data-tt-fonction="${escapeHtml(fonctionOf(c))}">${escapeHtml(c.Nom)} ${escapeHtml(c.Prenom)} <button type="button" class="sgm-remove" data-cand-id="${c.id}" title="Retirer du sous-groupe">×</button></span>`).join('')
    : '<span class="empty-state">Aucun stagiaire pour l\'instant.</span>';

  const rowsHtml = available.length
    ? available.map((c) => `<tr><td><input type="checkbox" class="sgm-check" data-cand-id="${c.id}"></td><td>${escapeHtml(c.Nom)} ${escapeHtml(c.Prenom)}</td><td>${escapeHtml(c.Sous_groupe || '—')}</td></tr>`).join('')
    : '<tr><td colspan="3" class="empty-state">Tous les stagiaires validés sont déjà dans ce sous-groupe.</td></tr>';

  const datalistOptions = available.map((c) => `<option value="${escapeHtml(c.Nom + ' ' + c.Prenom)}">`).join('');

  const modal = openModal(`
    <h2>Sous-groupe « ${escapeHtml(groupName)} »</h2>
    <p class="section-sub">Membres actuels :</p>
    <div class="sg-board" style="margin-bottom:14px;">${currentHtml}</div>

    <p class="section-sub">Ajouter par nom (autocomplétion) :</p>
    <div class="grid-2">
      <div class="field"><label for="sgmName">Nom du stagiaire</label><input type="text" id="sgmName" list="sgmNames" placeholder="Tapez un nom…" data-enter-submit="sgmAddByName"></div>
      <div class="field" style="justify-content:flex-end;"><button type="button" class="btn btn-secondary" id="sgmAddByName">Ajouter</button></div>
    </div>
    <datalist id="sgmNames">${datalistOptions}</datalist>

    <p class="section-sub" style="margin-top:14px;">Ou cocher dans la liste :</p>
    <div class="table-scroll"><table class="data-table"><thead><tr><th></th><th>Stagiaire</th><th>Sous-groupe actuel</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>

    <div class="modal-actions">
      <button type="button" class="btn btn-secondary" id="sgmCancel">Fermer</button>
      <button type="button" class="btn btn-primary" id="sgmApply">Ajouter la sélection</button>
    </div>
  `);

  bindStagiaireTooltips(modal);
  ensureStagiaireTooltipDocListener();

  modal.querySelector('#sgmCancel').addEventListener('click', closeModal);

  modal.querySelectorAll('.sgm-remove').forEach((btn) => btn.addEventListener('click', async () => {
    try {
      await updateRecord('Candidats_du_stage', Number(btn.getAttribute('data-cand-id')), { Sous_groupe: '' });
      closeModal(); render(); openSousGroupeModal(stage, groupName);
    } catch (err) { flashError('Erreur', err); }
  }));

  modal.querySelector('#sgmApply').addEventListener('click', async () => {
    const ids = Array.from(modal.querySelectorAll('.sgm-check:checked')).map((el) => Number(el.getAttribute('data-cand-id')));
    if (!ids.length) { showFlash('Sélectionnez au moins un stagiaire.', 'error'); return; }
    try {
      await DocFPGC.applyUserActions(ids.map((id) => ['UpdateRecord', physTable('Candidats_du_stage'), id, { Sous_groupe: groupName }]));
      await loadTable('Candidats_du_stage');
      closeModal(); showFlash(ids.length + ' stagiaire(s) ajouté(s) au sous-groupe.', 'ok'); render();
    } catch (err) { flashError('Erreur', err); }
  });

  modal.querySelector('#sgmAddByName').addEventListener('click', async () => {
    const typed = modal.querySelector('#sgmName').value.trim();
    if (!typed) return;
    const target = normalize(typed);
    const match = available.find((c) => normalize(c.Nom + ' ' + c.Prenom) === target) || available.find((c) => normalize(c.Nom + ' ' + c.Prenom).includes(target));
    if (!match) { showFlash('Aucun stagiaire correspondant (vérifiez l\'orthographe, ou utilisez le tableau ci-dessous).', 'error'); return; }
    try {
      await updateRecord('Candidats_du_stage', match.id, { Sous_groupe: groupName });
      closeModal(); showFlash('Stagiaire ajouté.', 'ok'); render(); openSousGroupeModal(stage, groupName);
    } catch (err) { flashError('Erreur', err); }
  });
}

// Bulle d'information stagiaire (académie / fonction) — un seul élément DOM partagé entre toutes
// les étiquettes de sous-groupe (tableau de bord glisser-déposer et fenêtre contextuelle
// d'ajout), affiché au survol et/ou au clic/focus d'une étiquette « .sg-chip-stagiaire » pour
// aider la répartition sans avoir à rouvrir la fiche du candidat. Positionné en JS (position:
// fixed) plutôt qu'en CSS pur, pour rester lisible même près du bord de l'écran.
function stagiaireTooltipContent(el) {
  const nom = el.getAttribute('data-tt-nom') || '';
  const academie = el.getAttribute('data-tt-academie') || '';
  const fonction = el.getAttribute('data-tt-fonction') || '';
  return `<div class="sg-tooltip-name">${escapeHtml(nom)}</div>`
    + `<div class="sg-tooltip-row"><strong>Académie</strong> — ${academie ? escapeHtml(academie) : 'non renseignée'}</div>`
    + `<div class="sg-tooltip-row"><strong>Fonction</strong> — ${fonction ? escapeHtml(fonction) : 'non renseignée'}</div>`;
}

function getStagiaireTooltipEl() {
  let el = document.getElementById('sgTooltip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'sgTooltip';
    el.className = 'sg-tooltip';
    el.hidden = true;
    el.setAttribute('role', 'tooltip');
    document.body.appendChild(el);
  }
  return el;
}

function showStagiaireTooltip(chipEl) {
  const tt = getStagiaireTooltipEl();
  tt.innerHTML = stagiaireTooltipContent(chipEl);
  tt.hidden = false;
  const chipRect = chipEl.getBoundingClientRect();
  const ttRect = tt.getBoundingClientRect();
  let left = chipRect.left;
  let top = chipRect.bottom + 6;
  if (left + ttRect.width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - ttRect.width - 8);
  if (top + ttRect.height > window.innerHeight - 8) top = Math.max(8, chipRect.top - ttRect.height - 6);
  tt.style.left = left + 'px';
  tt.style.top = top + 'px';
}

function hideStagiaireTooltip() {
  const tt = document.getElementById('sgTooltip');
  if (tt) { tt.hidden = true; state.sgTooltipPinned = null; }
}

// Câble le survol/clic/focus d'informations sur un lot d'étiquettes stagiaire déjà présentes
// dans le DOM (tableau de bord des sous-groupes, ou fenêtre contextuelle d'ajout) — appelé après
// chaque rendu concerné, jamais mémorisé d'un rendu à l'autre puisque les éléments sont recréés.
function bindStagiaireTooltips(root) {
  root.querySelectorAll('.sg-chip-stagiaire').forEach((el) => {
    el.setAttribute('tabindex', '0');
    el.addEventListener('mouseenter', () => showStagiaireTooltip(el));
    el.addEventListener('mouseleave', () => { if (state.sgTooltipPinned !== el) hideStagiaireTooltip(); });
    el.addEventListener('focus', () => showStagiaireTooltip(el));
    el.addEventListener('blur', () => { if (state.sgTooltipPinned !== el) hideStagiaireTooltip(); });
    el.addEventListener('click', (e) => {
      // Ne concurrence pas le glisser-déposer (dragstart) : un simple clic sans déplacement
      // n'en déclenche pas. Clic = épingle la bulle ouverte (utile tactile/sans survol) ; un
      // second clic sur la même étiquette, ou ailleurs (voir écouteur document plus bas), la
      // referme. Un clic sur le bouton « retirer » (×) de la fenêtre contextuelle ne doit
      // épingler/dépingler aucune bulle — laisser son propre gestionnaire agir seul.
      if (e.target.closest('.sgm-remove')) return;
      e.stopPropagation();
      if (state.sgTooltipPinned === el) { hideStagiaireTooltip(); return; }
      state.sgTooltipPinned = el;
      showStagiaireTooltip(el);
    });
  });
}

// Un seul écouteur global, posé une fois (garde via state.sgTooltipDocBound), pour refermer une
// bulle épinglée par clic dès qu'on clique en dehors d'une étiquette ou de la bulle elle-même.
function ensureStagiaireTooltipDocListener() {
  if (state.sgTooltipDocBound) return;
  state.sgTooltipDocBound = true;
  document.addEventListener('click', (e) => {
    if (!state.sgTooltipPinned) return;
    if (e.target.closest && (e.target.closest('.sg-chip-stagiaire') || e.target.closest('#sgTooltip'))) return;
    hideStagiaireTooltip();
  });
}

function renderSousGroupes(stage) {
  const formateurs = intervenantsForStage(stage.id).filter((i) => i.Type === 'Formateur');
  const valides = candidatesForStage(stage.id).filter((c) => c.Statut === 'Stagiaire' || c.Statut === 'Formé');
  const groups = groupsForStage(stage);

  const chipFormateur = (f) => `<span class="sg-chip" draggable="true" data-kind="formateur" data-id="${f.id}">${escapeHtml(f.Nom)}</span>`;
  const stagiaireFonction = (c) => [c.Grade_long, c.Discipline_d_exercice].filter(Boolean).join(' — ');
  const chipStagiaire = (c) => `<span class="sg-chip sg-chip-stagiaire" draggable="true" data-kind="stagiaire" data-id="${c.id}" data-tt-nom="${escapeHtml(c.Nom + ' ' + c.Prenom)}" data-tt-academie="${escapeHtml(c.Academie_d_affectation || '')}" data-tt-fonction="${escapeHtml(stagiaireFonction(c))}">${escapeHtml(c.Nom)} ${escapeHtml(c.Prenom)}</span>`;

  const groupCard = (g, isPool) => {
    const fmts = isPool ? formateurs.filter((f) => !f.Sous_groupe || !groups.includes(f.Sous_groupe)) : formateurs.filter((f) => f.Sous_groupe === g);
    const membres = isPool ? valides.filter((c) => !c.Sous_groupe || !groups.includes(c.Sous_groupe)) : valides.filter((c) => c.Sous_groupe === g);
    return `
      <div class="sg-group${isPool ? ' sg-pool' : ''}">
        <div class="sg-group-head">
          <h4>${isPool ? 'Non affectés' : escapeHtml(g)}</h4>
          ${isPool ? '' : `<div class="row-inline" style="gap:6px;">
            <button type="button" class="btn btn-small btn-secondary sg-add-stagiaires" data-group="${escapeHtml(g)}">+ Stagiaires</button>
            <button type="button" class="btn btn-small btn-danger sg-delete" data-group="${escapeHtml(g)}">Supprimer</button>
          </div>`}
        </div>
        <p class="sg-sub">Formateurs</p>
        <div class="sg-dropzone" data-group="${isPool ? '' : escapeHtml(g)}" data-kind="formateur">${fmts.length ? fmts.map(chipFormateur).join('') : '<span class="empty-state">—</span>'}</div>
        <p class="sg-sub">Stagiaires</p>
        <div class="sg-dropzone" data-group="${isPool ? '' : escapeHtml(g)}" data-kind="stagiaire">${membres.length ? membres.map(chipStagiaire).join('') : '<span class="empty-state">—</span>'}</div>
      </div>`;
  };

  const groupsHtml = groups.map((g) => groupCard(g, false)).join('') + groupCard(null, true);

  return `
    <div class="card">
      <h3>Créer un sous-groupe</h3>
      <p class="section-sub">Donnez un nom au sous-groupe, puis affectez formateurs et stagiaires par glisser-déposer ci-dessous — indépendamment l'un de l'autre.</p>
      <div class="grid-2">
        <div class="field"><label for="sgName">Nom du sous-groupe</label><input type="text" id="sgName" placeholder="Groupe A"></div>
        <div class="field" style="justify-content:flex-end;"><button type="button" class="btn btn-primary" id="sgCreate">Créer le sous-groupe</button></div>
      </div>
    </div>
    <div class="sg-board">${groupsHtml}</div>
  `;
}

function bindSousGroupes(stage) {
  // Un re-rendu de l'onglet (ex. juste après un dépôt glisser-déposer) reconstruit tout le DOM
  // du tableau de bord des sous-groupes : toute bulle d'info encore affichée pointerait alors
  // vers une étiquette qui n'existe plus. On la referme systématiquement ici, avant de recâbler
  // les nouvelles étiquettes.
  hideStagiaireTooltip();
  ensureStagiaireTooltipDocListener();
  document.getElementById('sgCreate').addEventListener('click', () => {
    const input = document.getElementById('sgName');
    const name = input.value.trim();
    if (!name) { showFlash('Le nom du sous-groupe est requis.', 'error'); return; }
    createSousGroupe(stage, name);
  });
  document.querySelectorAll('.sg-delete').forEach((el) => el.addEventListener('click', () => {
    const g = el.getAttribute('data-group');
    if (window.confirm(`Supprimer le sous-groupe « ${g} » ? Les formateurs et stagiaires affectés seront désaffectés.`)) deleteSousGroupe(stage, g);
  }));
  document.querySelectorAll('.sg-add-stagiaires').forEach((el) => el.addEventListener('click', () => {
    openSousGroupeModal(stage, el.getAttribute('data-group'));
  }));
  bindStagiaireTooltips(document);
  document.querySelectorAll('.sg-chip').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: el.getAttribute('data-kind'), id: el.getAttribute('data-id') }));
      e.dataTransfer.effectAllowed = 'move';
    });
  });
  document.querySelectorAll('.sg-dropzone').forEach((el) => {
    el.addEventListener('dragover', (e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; el.classList.add('drag-over'); });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.classList.remove('drag-over');
      let data;
      try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (err) { return; }
      const zoneKind = el.getAttribute('data-kind');
      if (data.kind !== zoneKind) { showFlash('Un formateur ne peut être déposé que dans une zone Formateurs (et de même pour les stagiaires).', 'error'); return; }
      const groupName = el.getAttribute('data-group') || '';
      try {
        if (data.kind === 'formateur') await updateRecord('Intervenants_du_stage', Number(data.id), { Sous_groupe: groupName });
        else await updateRecord('Candidats_du_stage', Number(data.id), { Sous_groupe: groupName });
        render();
      } catch (err) { flashError('Erreur', err); }
    });
  });
}

// Suppression d'un formateur/intervenant (fonctionnalité manquante, ajoutée à la demande de
// l'utilisateur). Les créneaux de planning qui lui étaient assignés ne sont pas supprimés — ils
// sont désaffectés (Intervenant remis à vide) plutôt que laissés avec une référence à une ligne
// qui n'existe plus, même si `byId()` gère déjà silencieusement ce cas ailleurs dans ce fichier
// (mieux vaut ne jamais compter dessus qu'en avoir besoin). Un seul appel `applyUserActions`,
// mélangeant UpdateRecord (désaffectation) et RemoveRecord (suppression), sur le même principe que
// deleteSousGroupe() plus bas (déjà un mélange de tables dans un seul appel).
async function deleteIntervenant(stage, intervId) {
  const creneauxAffectes = planningForStage(stage.id).filter((p) => p.Intervenant === intervId);
  const actions = creneauxAffectes.map((p) => ['UpdateRecord', physTable('Planning_du_stage'), p.id, { Intervenant: null }]);
  actions.push(['RemoveRecord', physTable('Intervenants_du_stage'), intervId]);
  try {
    await DocFPGC.applyUserActions(actions);
    await loadTable('Planning_du_stage');
    await loadTable('Intervenants_du_stage');
    showFlash(creneauxAffectes.length
      ? `Supprimé — ${creneauxAffectes.length} créneau(x) désaffecté(s), pas supprimé(s).`
      : 'Supprimé.', 'ok');
  } catch (err) { flashError('Erreur', err); }
  render();
}

/* -- Rendu de l'onglet --------------------------------------------------- */

function renderIngenierie(stage) {
  const intervenants = intervenantsForStage(stage.id);
  const formateurs = intervenants.filter((i) => i.Type === 'Formateur');
  const externes = intervenants.filter((i) => i.Type === 'Intervenant');
  const planning = planningForStage(stage.id);
  const volumeMinutes = planning.reduce((sum, p) => sum + (Number(p.Duree) || 0), 0);

  // Bouton de suppression (demande explicite de l'utilisateur — cette fonctionnalité n'existait pas
  // du tout jusqu'ici : un formateur/intervenant ajouté par erreur ne pouvait pas être retiré). Voir
  // deleteIntervenant() : les créneaux de planning qui lui sont assignés sont désaffectés plutôt que
  // supprimés, jamais laissés avec une référence à une ligne qui n'existe plus.
  const formateurRows = formateurs.length ? formateurs.map((f) => `<li><span>${escapeHtml(f.Nom)}${f.Sous_groupe ? ' — sous-groupe ' + escapeHtml(f.Sous_groupe) : ''}</span><span class="row-inline" style="gap:10px;"><span class="muted">${escapeHtml(f.Role_specialite || '')}</span><button type="button" class="btn btn-small btn-danger iv-delete" data-interv-id="${f.id}">Supprimer</button></span></li>`).join('') : '<li class="empty-state">Aucun formateur.</li>';
  const externeRows = externes.length ? externes.map((i) => `<li><span>${escapeHtml(i.Nom)}${i.Organisme ? ' — ' + escapeHtml(i.Organisme) : ''}</span><span class="row-inline" style="gap:10px;"><label class="row-inline" style="font-size:12px;"><input type="checkbox" class="interv-confirme" data-interv-id="${i.id}" ${i.Confirme ? 'checked' : ''}> Confirmé</label><button type="button" class="btn btn-small btn-danger iv-delete" data-interv-id="${i.id}">Supprimer</button></span></li>`).join('') : '<li class="empty-state">Aucun intervenant.</li>';

  return `
    <div class="grid-2">
      <div class="card"><h3>Formateurs (récurrents, internes)</h3><ul class="list-plain">${formateurRows}</ul></div>
      <div class="card"><h3>Intervenants (ponctuels, externes)</h3><ul class="list-plain">${externeRows}</ul></div>
    </div>
    <div class="card">
      <h3>Ajouter un formateur ou un intervenant</h3>
      <div class="grid-4">
        <div class="field"><label for="ivNom">Nom</label><input type="text" id="ivNom"></div>
        <div class="field"><label for="ivType">Type</label><select id="ivType"><option value="Formateur">Formateur</option><option value="Intervenant">Intervenant</option></select></div>
        <div class="field"><label for="ivRole">Rôle / spécialité</label><input type="text" id="ivRole"></div>
        <div class="field"><label for="ivOrganisme">Organisme (intervenant externe)</label><input type="text" id="ivOrganisme"></div>
      </div>
      <div class="field"><label for="ivContact">Contact</label><input type="text" id="ivContact"></div>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="ivAdd">Ajouter</button></div>
    </div>

    <h3 class="section-title" style="font-size:16px;">Sous-groupes pédagogiques</h3>
    ${renderSousGroupes(stage)}

    <h3 class="section-title" style="font-size:16px; margin-top:22px;">Planning</h3>
    <div class="card">
      <p class="section-sub">Volume horaire total : ${(volumeMinutes / 60).toFixed(1)} h — jours limités à l'intervalle du stage (${fmtDateFr(stage.Date_de_debut_de_session)} → ${fmtDateFr(stage.Date_de_fin_de_session)}), créneaux 08h00–20h00 par pas de 30 min. Glissez un module obligatoire sur la grille, ou cliquez une case vide pour créer un créneau (module complémentaire compris, avec autocomplétion). Cliquez un créneau déjà placé pour l'assigner à un formateur/intervenant, le modifier ou le supprimer, ou tirez la petite poignée en bas du bloc pour l'étendre/réduire par pas de 30 min — au clavier, atteignez-le par tabulation, déplacez-le avec les flèches (jour à gauche/droite, horaire en haut/bas), redimensionnez-le avec Maj+flèches, et ouvrez-le avec Entrée. Un chevauchement est toujours refusé pour une même ressource (formateur/intervenant ou sous-groupe), à la souris comme au clavier.</p>
      <div class="row-inline-radio">
        <span class="muted">Code couleur des créneaux :</span>
        <label><input type="radio" name="plColorBy" value="intervenant" ${state.planningColorBy === 'intervenant' ? 'checked' : ''}> par formateur / intervenant</label>
        <label><input type="radio" name="plColorBy" value="modalite" ${state.planningColorBy === 'modalite' ? 'checked' : ''}> par modalité</label>
        <label><input type="radio" name="plColorBy" value="sous_groupe" ${state.planningColorBy === 'sous_groupe' ? 'checked' : ''}> par sous-groupe</label>
      </div>
      ${renderPlanningGrid(stage)}${renderPlanningLegend(stage)}
      <div class="pg-palette-col" style="margin-top:14px;">
        <p class="pg-palette-group" style="margin-top:0;">Modules obligatoires (${escapeHtml(stageNiveauRow(stage) ? stageNiveauRow(stage).Niveau_du_stage : '—')}) — glissez-les sur le planning</p>
        <div class="pg-palette pg-palette-row">${renderModulePalette(stage)}</div>
      </div>
    </div>

    <div class="card">
      <h3>Indicateurs de volume horaire</h3>
      ${renderPlanningIndicators(stage)}
    </div>

    <div class="card">
      <h3>Conformité aux modules obligatoires</h3>
      ${renderConformitePlanning(stage)}
    </div>

    <div class="card">
      <h3>Ajouter un créneau sans glisser-déposer (accessible au clavier)</h3>
      <p class="field-help">Pour créer un nouveau créneau au clavier, utilisez ce formulaire. Un créneau déjà placé sur la grille se déplace directement au clavier (voir plus haut).</p>
      <div class="grid-4">
        <div class="field"><label for="plJour">Jour</label><input type="date" id="plJour" min="${fromEpochToDateInput(stage.Date_de_debut_de_session)}" max="${fromEpochToDateInput(stage.Date_de_fin_de_session)}"></div>
        <div class="field"><label for="plHeure">Heure de début</label><input type="time" id="plHeure" min="08:00" max="19:30" step="1800"></div>
        <div class="field"><label for="plDuree">Durée (min)</label><input type="number" id="plDuree" min="30" step="30" value="60"></div>
        <div class="field"><label for="plIntervenant">Formateur / intervenant</label><select id="plIntervenant"><option value="">—</option>${intervenants.map((i) => `<option value="${i.id}">${escapeHtml(i.Nom)} (${escapeHtml(i.Type || '')})</option>`).join('')}</select></div>
      </div>
      <div class="grid-3">
        <div class="field"><label for="plTitre">Titre du module</label><input type="text" id="plTitre"></div>
        <div class="field"><label for="plModalite">Modalité</label><input type="text" id="plModalite" placeholder="Présentiel, distanciel…"></div>
        <div class="field"><label for="plSousGroupe">Sous-groupe</label><select id="plSousGroupe"><option value="">— Aucun —</option>${groupsForStage(stage).map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('')}</select>${sousGroupeColonneManquanteHtml()}</div>
      </div>
      <div class="actions-bar"><button type="button" class="btn btn-primary" id="plAdd">Placer sur le planning</button></div>
    </div>
  `;
}

function bindIngenierie(stage) {
  document.querySelectorAll('input[name="plColorBy"]').forEach((el) => el.addEventListener('change', (e) => {
    if (e.target.checked) { state.planningColorBy = e.target.value; render(); }
  }));

  document.querySelectorAll('.interv-confirme').forEach((el) => el.addEventListener('change', async (e) => {
    try { await updateRecord('Intervenants_du_stage', Number(e.target.getAttribute('data-interv-id')), { Confirme: e.target.checked }); }
    catch (err) { flashError('Erreur', err); }
  }));

  document.querySelectorAll('.iv-delete').forEach((el) => el.addEventListener('click', () => {
    const id = Number(el.getAttribute('data-interv-id'));
    const interv = byId('Intervenants_du_stage', id);
    const nom = interv ? interv.Nom : 'cette personne';
    const nbCreneaux = planningForStage(stage.id).filter((p) => p.Intervenant === id).length;
    const avertissement = nbCreneaux
      ? ` ${nbCreneaux} créneau(x) de planning lui sont actuellement assignés — ils resteront sur le planning, simplement désaffectés.`
      : '';
    if (!window.confirm(`Supprimer ${nom} ?${avertissement}`)) return;
    deleteIntervenant(stage, id);
  }));

  document.getElementById('ivAdd').addEventListener('click', async () => {
    const nom = document.getElementById('ivNom').value.trim();
    const type = document.getElementById('ivType').value;
    const role = document.getElementById('ivRole').value.trim();
    const organisme = document.getElementById('ivOrganisme').value.trim();
    const contact = document.getElementById('ivContact').value.trim();
    if (!nom) { showFlash('Le nom est requis.', 'error'); return; }
    const fields = { Stage: stage.id, Nom: nom, Type: type, Role_specialite: role, Contact: contact };
    if (type === 'Intervenant') fields.Organisme = organisme;
    try { await addRecord('Intervenants_du_stage', fields); showFlash('Ajouté.', 'ok'); render(); }
    catch (err) { flashError('Erreur', err); }
  });

  bindSousGroupes(stage);

  // Palette → grille (nouveau créneau), et créneau existant → grille (déplacement), glisser-déposer.
  let pgBlockDragging = false;
  // Idem pour le redimensionnement à la souris (voir plus bas) : contrairement au glisser-déposer
  // natif ci-dessus, qui supprime lui-même le `click` suivant, un redimensionnement par pointeur
  // est suivi d'un vrai `click` du navigateur au relâchement — et sa cible n'est pas forcément la
  // poignée elle-même (si le pointeur a fini sa course ailleurs sur le bloc, par exemple après
  // avoir buté sur la durée minimale de 30 min en réduisant), donc un simple stopPropagation posé
  // sur la seule poignée ne suffit pas à l'arrêter dans tous les cas. Même garde-fou que
  // `pgBlockDragging` : positionné au pointerdown, relâché après le `click` qui suit le
  // pointerup (via setTimeout(…, 0), pour laisser ce clic s'exécuter puis être ignoré).
  let pgBlockResizing = false;

  document.querySelectorAll('.pg-palette-item').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'new-module', moduleId: el.getAttribute('data-module-id') }));
      // 'all' plutôt que 'copy' : le créneau cible fixe un seul dropEffect ('move', réutilisé aussi
      // pour le déplacement de créneaux existants) — il doit rester compatible avec effectAllowed
      // ici, sans quoi certains navigateurs annulent silencieusement le drop.
      e.dataTransfer.effectAllowed = 'all';
    });
  });
  // Déplacement au clavier d'un créneau déjà placé (pendant du glisser-déposer souris ci-dessous) —
  // FR-008 : "placement par glisser-déposer à la souris ET au clavier". Chaque .pg-block est
  // atteignable par tabulation (tabindex="0" posé dans renderPlanningGrid) ; les flèches
  // haut/bas déplacent d'un pas de 30 min dans la même journée, gauche/droite changent de jour (à
  // heure égale), et Entrée/Espace ouvrent la même modale d'édition que le clic. `pgKeyMoveBusy`
  // évite d'empiler plusieurs déplacements si une touche est maintenue enfoncée pendant qu'un
  // premier déplacement est encore en cours d'écriture côté Grist (même logique de garde que
  // `pgBlockDragging` ci-dessus pour le glisser-déposer). Après un déplacement réussi, le focus est
  // reposé sur le même créneau (par id) une fois le rendu terminé : sans ça, chaque flèche forcerait
  // à retabuler jusqu'au bloc, rendant l'ajustement fin injouable au clavier.
  let pgKeyMoveBusy = false;

  // Redimensionnement à la souris (extension explicitement demandée) : une poignée en bas de
  // chaque bloc (.pg-resize-handle) suit le pointeur verticalement pendant l'appui — aperçu visuel
  // en direct (simple changement de `height` CSS), aucune écriture Grist tant que le bouton n'est
  // pas relâché — puis un seul `updateRecord` au relâchement, avec le même contrôle de
  // chevauchement (formateur/intervenant OU sous-groupe) que le déplacement ci-dessus. Écouteurs
  // posés sur `document` (comme le glisser-déposer clavier/souris déjà en place) pour continuer à
  // recevoir les événements même si le pointeur quitte la poignée pendant le geste.
  let pgResizeCtx = null;
  function onResizePointerMove(e) {
    if (!pgResizeCtx) return;
    const { dayBodyRect, startSlot, maxSlots, el } = pgResizeCtx;
    const pointerSlot = Math.floor((e.clientY - dayBodyRect.top) / PLANNING_ROW_PX);
    const newSpan = Math.max(1, Math.min(maxSlots, pointerSlot - startSlot + 1));
    pgResizeCtx.previewSpan = newSpan;
    el.style.height = (newSpan * PLANNING_ROW_PX - 2) + 'px';
    el.classList.add('pg-resizing');
  }
  function onResizePointerUp() {
    document.removeEventListener('pointermove', onResizePointerMove);
    document.removeEventListener('pointerup', onResizePointerUp);
    // Laisse le `click` de fin de geste (émis par le navigateur juste après ce pointerup, quelle
    // que soit sa cible exacte sur le bloc) se produire et être ignoré par le garde-fou du click
    // handler ci-dessus, avant de relâcher le drapeau au tick suivant.
    setTimeout(() => { pgBlockResizing = false; }, 0);
    if (!pgResizeCtx) return;
    const { el, planningId, startSpan, previewSpan } = pgResizeCtx;
    pgResizeCtx = null;
    el.classList.remove('pg-resizing');
    if (previewSpan === startSpan) return; // relâché sans déplacement réel : rien à écrire
    (async () => {
      const p = byId('Planning_du_stage', planningId);
      if (!p) return;
      const newDuree = previewSpan * PLANNING_SLOT_MINUTES;
      const conflict = planningConflict(stage, { excludeId: planningId, intervenantId: p.Intervenant, sousGroupe: p.Sous_groupe, dayEpoch: p.Jour, heure: p.Heure_de_debut, duree: newDuree });
      // Chevauchement détecté : on ne garde jamais l'aperçu visuel non enregistré — un rendu
      // complet remet la hauteur du bloc à sa vraie valeur (celle encore en base).
      if (conflict) { showFlash(`Redimensionnement refusé : ce ${conflict} est déjà engagé sur un créneau qui chevaucherait celui-ci.`, 'error'); render(); return; }
      try {
        await updateRecord('Planning_du_stage', planningId, { Duree: newDuree });
        showFlash('Créneau redimensionné.', 'ok');
        render();
      } catch (err) { flashError('Erreur', err); render(); }
    })();
  }

  document.querySelectorAll('.pg-block').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      pgBlockDragging = true;
      e.dataTransfer.setData('text/plain', JSON.stringify({ kind: 'move-block', planningId: el.getAttribute('data-planning-id') }));
      e.dataTransfer.effectAllowed = 'all';
      e.stopPropagation();
      setTimeout(() => el.classList.add('pg-dragging'), 0);
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('pg-dragging');
      setTimeout(() => { pgBlockDragging = false; }, 0);
    });
    el.addEventListener('click', () => {
      if (pgBlockDragging || pgBlockResizing) return;
      openPlanningBlockModal(Number(el.getAttribute('data-planning-id')), stage);
    });
    el.addEventListener('keydown', async (e) => {
      const planningId = Number(el.getAttribute('data-planning-id'));
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPlanningBlockModal(planningId, stage);
        return;
      }
      // Maj+flèches : redimensionne (pendant clavier de la poignée souris ci-dessous) plutôt que de
      // déplacer — Haut réduit d'un pas de 30 min, Bas étend d'un pas de 30 min, toujours borné à
      // une durée minimale de 30 min et à ne jamais dépasser 20h00 le même jour.
      if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        if (pgKeyMoveBusy) return;
        const p = byId('Planning_du_stage', planningId);
        if (!p) return;
        const startSlot = slotIndexFromTime(p.Heure_de_debut);
        const newSpan = spanFromDuration(p.Duree) + (e.key === 'ArrowUp' ? -1 : 1);
        if (newSpan < 1 || startSlot + newSpan > PLANNING_SLOT_COUNT) return; // mini 30 min, jamais après 20h00
        const newDuree = newSpan * PLANNING_SLOT_MINUTES;
        const conflict = planningConflict(stage, { excludeId: planningId, intervenantId: p.Intervenant, sousGroupe: p.Sous_groupe, dayEpoch: p.Jour, heure: p.Heure_de_debut, duree: newDuree });
        if (conflict) { showFlash(`Redimensionnement refusé : ce ${conflict} est déjà engagé sur un créneau qui chevaucherait celui-ci.`, 'error'); return; }
        pgKeyMoveBusy = true;
        try {
          await updateRecord('Planning_du_stage', planningId, { Duree: newDuree });
          render();
          const resized = document.querySelector(`.pg-block[data-planning-id="${planningId}"]`);
          if (resized) resized.focus();
        } catch (err) { flashError('Erreur', err); }
        finally { pgKeyMoveBusy = false; }
        return;
      }
      const slotDelta = { ArrowUp: -1, ArrowDown: 1 }[e.key];
      const dayDelta = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (slotDelta === undefined && dayDelta === undefined) return;
      e.preventDefault();
      if (pgKeyMoveBusy) return;
      const p = byId('Planning_du_stage', planningId);
      if (!p) return;
      let dayEpoch = p.Jour;
      let heure = p.Heure_de_debut;
      if (dayDelta !== undefined) {
        const days = computeStageDays(stage);
        const newIdx = days.indexOf(dayEpoch) + dayDelta;
        if (newIdx < 0 || newIdx >= days.length) return; // hors de l'intervalle du stage : on ne bouge pas
        dayEpoch = days[newIdx];
      } else {
        const newSlot = slotIndexFromTime(heure) + slotDelta;
        if (newSlot < 0 || newSlot > PLANNING_SLOT_COUNT - spanFromDuration(p.Duree)) return; // hors 08h00–20h00
        heure = timeFromSlotIndex(newSlot);
      }
      const conflict = planningConflict(stage, { excludeId: planningId, intervenantId: p.Intervenant, sousGroupe: p.Sous_groupe, dayEpoch, heure, duree: p.Duree });
      if (conflict) { showFlash(`Déplacement refusé : ce ${conflict} est déjà engagé sur un créneau qui chevaucherait celui-ci.`, 'error'); return; }
      pgKeyMoveBusy = true;
      try {
        await updateRecord('Planning_du_stage', planningId, { Jour: dayEpoch, Heure_de_debut: heure });
        render();
        const moved = document.querySelector(`.pg-block[data-planning-id="${planningId}"]`);
        if (moved) moved.focus();
      } catch (err) { flashError('Erreur', err); }
      finally { pgKeyMoveBusy = false; }
    });
    const resizeHandle = el.querySelector('.pg-resize-handle');
    if (resizeHandle) {
      // Défense en profondeur : si le `click` de fin de geste cible bien la poignée (le cas le
      // plus courant), il ne remonte même pas jusqu'à `.pg-block` — le garde-fou principal reste
      // `pgBlockResizing` ci-dessus, posé/relâché juste en dessous, car ce clic peut aussi cibler
      // un autre endroit du bloc si le pointeur a fini sa course ailleurs (ex. en butant sur la
      // durée minimale de 30 min en réduisant).
      resizeHandle.addEventListener('click', (e) => e.stopPropagation());
      resizeHandle.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation(); // n'initie jamais le dragstart natif du bloc parent (voir renderPlanningGrid)
        const planningId = Number(el.getAttribute('data-planning-id'));
        const p = byId('Planning_du_stage', planningId);
        if (!p) return;
        const dayBodyEl = el.closest('.pg-day-body');
        if (!dayBodyEl) return;
        // Posé seulement une fois sûr d'aller au bout du geste (voir les deux `if` ci-dessus) :
        // les écouteurs pointermove/pointerup qui relâchent ce drapeau ne sont attachés que
        // maintenant — le poser plus tôt risquerait de le laisser bloqué à `true` pour toujours
        // si l'une de ces sorties anticipées était empruntée.
        pgBlockResizing = true;
        const startSlot = slotIndexFromTime(p.Heure_de_debut);
        const startSpan = spanFromDuration(p.Duree);
        pgResizeCtx = {
          el, planningId, startSpan, previewSpan: startSpan, startSlot,
          maxSlots: PLANNING_SLOT_COUNT - startSlot,
          dayBodyRect: dayBodyEl.getBoundingClientRect(),
        };
        document.addEventListener('pointermove', onResizePointerMove);
        document.addEventListener('pointerup', onResizePointerUp);
      });
    }
  });
  // Délégation au niveau de la colonne (.pg-day-body) plutôt que sur chaque .pg-slot-row :
  // les blocs (.pg-block) sont en position:absolute et recouvrent visuellement les créneaux
  // déjà occupés, ce qui empêchait tout drop (et Playwright de cibler l'élément) sur un
  // créneau non vide. Comme les événements drag remontent (bubbling), on les capte sur le
  // conteneur du jour et on calcule le créneau ciblé à partir de la position verticale du
  // curseur, indépendamment de l'élément DOM précisément survolé.
  function slotIndexFromPointer(dayBodyEl, clientY) {
    const rect = dayBodyEl.getBoundingClientRect();
    const idx = Math.floor((clientY - rect.top) / PLANNING_ROW_PX);
    return Math.max(0, Math.min(PLANNING_SLOT_COUNT - 1, idx));
  }
  function highlightSlot(dayBodyEl, slotIdx) {
    dayBodyEl.querySelectorAll('.pg-slot-row.drag-over').forEach((r) => r.classList.remove('drag-over'));
    const row = dayBodyEl.querySelector(`.pg-slot-row[data-slot="${slotIdx}"]`);
    if (row) row.classList.add('drag-over');
  }
  document.querySelectorAll('.pg-day-body').forEach((el) => {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      highlightSlot(el, slotIndexFromPointer(el, e.clientY));
    });
    el.addEventListener('dragleave', (e) => {
      if (!el.contains(e.relatedTarget)) el.querySelectorAll('.pg-slot-row.drag-over').forEach((r) => r.classList.remove('drag-over'));
    });
    el.addEventListener('drop', async (e) => {
      e.preventDefault();
      el.querySelectorAll('.pg-slot-row.drag-over').forEach((r) => r.classList.remove('drag-over'));
      let payload;
      try { payload = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (err) { return; }
      const dayEpoch = Number(el.getAttribute('data-day'));
      const heure = timeFromSlotIndex(slotIndexFromPointer(el, e.clientY));

      if (payload.kind === 'new-module') {
        const mod = byId('Modules_de_formation', Number(payload.moduleId));
        if (!mod) return;
        const duree = moduleDuration(mod);
        try {
          await addRecord('Planning_du_stage', { Stage: stage.id, Jour: dayEpoch, Heure_de_debut: heure, Duree: duree, Titre: mod.Titre, Modalite: '', Intervenant: null });
          showFlash('Module placé — cliquez dessus pour l\'assigner à un formateur/intervenant.', 'ok');
          render();
        } catch (err) { flashError('Erreur', err); }
        return;
      }

      if (payload.kind === 'move-block') {
        const planningId = Number(payload.planningId);
        const p = byId('Planning_du_stage', planningId);
        if (!p) return;
        const conflict = planningConflict(stage, { excludeId: planningId, intervenantId: p.Intervenant, sousGroupe: p.Sous_groupe, dayEpoch, heure, duree: p.Duree });
        if (conflict) { showFlash(`Déplacement refusé : ce ${conflict} est déjà engagé sur un créneau qui chevaucherait celui-ci.`, 'error'); return; }
        try {
          await updateRecord('Planning_du_stage', planningId, { Jour: dayEpoch, Heure_de_debut: heure });
          showFlash('Créneau déplacé.', 'ok');
          render();
        } catch (err) { flashError('Erreur', err); }
      }
    });
    // Clic sur une case vide (pas sur un bloc déjà placé, qui a son propre gestionnaire de clic
    // pour ouvrir sa modale d'édition) : ouvre la création d'un créneau, jour/heure pré-remplis
    // d'après la position cliquée.
    el.addEventListener('click', (e) => {
      if (e.target.closest('.pg-block')) return;
      const dayEpoch = Number(el.getAttribute('data-day'));
      const heure = timeFromSlotIndex(slotIndexFromPointer(el, e.clientY));
      openPlanningCreateModal(stage, dayEpoch, heure);
    });
  });

  document.getElementById('plAdd').addEventListener('click', async () => {
    const jour = document.getElementById('plJour').value;
    const heure = document.getElementById('plHeure').value;
    const duree = Number(document.getElementById('plDuree').value || 0);
    const intervenantId = Number(document.getElementById('plIntervenant').value || 0) || null;
    const sousGroupe = document.getElementById('plSousGroupe').value;
    const titre = document.getElementById('plTitre').value.trim();
    const modalite = document.getElementById('plModalite').value.trim();
    if (!jour || !heure || !duree) { showFlash('Jour, heure et durée sont requis.', 'error'); return; }
    const jourEpoch = toEpoch(jour);
    const conflict = planningConflict(stage, { excludeId: null, intervenantId, sousGroupe, dayEpoch: jourEpoch, heure, duree });
    if (conflict) { showFlash(`Ce ${conflict} est déjà engagé sur un créneau qui chevauche celui-ci.`, 'error'); return; }
    try {
      const champsPl = { Stage: stage.id, Jour: jourEpoch, Heure_de_debut: heure, Duree: duree, Titre: titre, Modalite: modalite, Intervenant: intervenantId };
      // Voir hasColumn() : Sous_groupe reste omis tant que la colonne n'existe pas sur le document réel.
      if (hasColumn('Planning_du_stage', 'Sous_groupe')) champsPl.Sous_groupe = sousGroupe;
      await addRecord('Planning_du_stage', champsPl);
      showFlash('Créneau ajouté.', 'ok'); render();
    } catch (err) { flashError('Erreur', err); }
  });
}
