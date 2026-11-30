/* =====================================================================
   Suivi FPGC v2 — tableau de bord « Pilotage de la formation » (reprise du pilotage académique de la v1)
   ---------------------------------------------------------------------
   Blocs du tableau de bord commun (format de PRISME) qui reprennent les indicateurs du widget de pilotage de la v1 :
   chiffres clés, repères (bon / à surveiller / critique), carte des établissements, couverture des postes par
   département, répartition des formés par fonction, progression annuelle, objectifs prévisionnels, taux de réponse
   aux enquêtes. Les calculs sont faits par Grist (colonnes formules du socle, commun/socle.js « Indicateurs ») : le
   tableau de bord ne fait qu'afficher, sur les lignes que chaque compte peut lire (département, académie, national).
   blocsPilotage(noms, aTable, aColonne) ne garde que les blocs dont les tables et colonnes existent (ou vont être
   créées par la même installation).
   Chargé par la page d'administration, avant metier/plan-installation.js.
   Définit (sur window.Socle) : blocsPilotage, TABLEAU_PILOTAGE_ID.
   ===================================================================== */
(function () {
  "use strict";
  const TABLEAU_PILOTAGE_ID = "pilotage";

  function blocsPilotage(noms, aTable, aColonne) {
    const blocs = [];
    const egal = (col, val) => ({ col, op: "eq", val });
    const tuile = (id, titre, source, measure, conds = [], card) => ({ id, type: "tile", title: titre, source, measure, conds, ...(card ? { card } : {}) });
    const croise = (id, titre, source, rows, measure, options = {}) => ({
      id,
      type: "cross",
      title: titre,
      source,
      measure,
      rows: { col: rows, grain: "jour" },
      cols: { col: options.cols || "", grain: "jour" },
      conds: options.conds || [],
      view: options.view || "both",
      chart: options.chart || "barh",
      sort: options.sort || "value",
      top: options.top || 40,
      ...(options.extra || {}),
    });
    const ok = (famille, ...cols) => aTable(famille) && cols.every((c) => aColonne(famille, c));
    const S = noms.stages,
      C = noms.candidats,
      E = noms.etablissements,
      D = noms.departements,
      A = noms.annuaire,
      Q = noms.enquete,
      O = noms.objectifs;

    /* Chiffres clés (v1 : « Chiffres clés » et « Tableau de repères ») */
    if (ok("stages", "Statut_du_stage")) {
      blocs.push(tuile("k-stages", "Stages programmés", S, { agg: "count" }));
      blocs.push(tuile("k-stages-clos", "Stages clôturés", S, { agg: "count" }, [egal("Statut_du_stage", "Clôturé")], { sub: "k-stages", subWord: "sur" }));
    }
    if (ok("candidats", "Statut")) {
      blocs.push(tuile("k-formes", "Personnels formés", C, { agg: "count" }, [egal("Statut", "Formé")]));
      blocs.push(tuile("k-attente", "Candidatures en liste d'attente", C, { agg: "count" }, [egal("Statut", "Liste d'attente")]));
    }
    if (ok("etablissements", "Cible_formation", "Postes_couverts")) {
      blocs.push(tuile("k-cible", "Postes à former (cible)", E, { agg: "sum", col: "Cible_formation" }));
      blocs.push(tuile("k-couverts", "Postes occupés par une personne formée", E, { agg: "sum", col: "Postes_couverts" }, [], { sub: "k-cible", subWord: "sur" }));
    }
    if (ok("etablissements", "Cible_formation", "Au_moins_un_forme")) {
      blocs.push(tuile("k-etabs", "Établissements concernés", E, { agg: "count" }, [{ col: "Cible_formation", op: "gt", val: "0" }]));
      blocs.push(tuile("k-etabs-formes", "Établissements avec au moins une personne formée", E, { agg: "count" }, [{ col: "Au_moins_un_forme", op: "true", val: "" }], { sub: "k-etabs", subWord: "sur" }));
    }
    if (ok("enquete", "Note_globale")) blocs.push(tuile("k-satisfaction", "Satisfaction moyenne (sur 5)", Q, { agg: "avg", col: "Note_globale" }));
    if (ok("stages", "Taux_de_reponse", "Statut_du_stage")) blocs.push(tuile("k-reponse", "Taux de réponse moyen aux enquêtes (%)", S, { agg: "avg", col: "Taux_de_reponse" }, [egal("Statut_du_stage", "Clôturé")]));

    /* Couverture des postes (v1 : « Taux de formation par département », « Cible auto ») */
    if (ok("departements", "Nom", "Taux_de_couverture"))
      blocs.push(croise("couverture-dep", "Taux de couverture des postes par département (%)", D, "Nom", { agg: "max", col: "Taux_de_couverture" }, { conds: [{ col: "Cible_formation", op: "gt", val: "0" }] }));
    if (ok("departements", "Statut_couverture"))
      blocs.push(croise("reperes-dep", "Repères par département (bon ≥ 90 %, à surveiller ≥ 70 %)", D, "Statut_couverture", { agg: "count" }, { chart: "pie", conds: [{ col: "Statut_couverture", op: "nempty", val: "" }] }));
    if (ok("reference", "Taux_de_couverture"))
      blocs.push(croise("couverture-aca", "Taux de couverture des postes par académie (%)", noms.reference, "Academie", { agg: "max", col: "Taux_de_couverture" }, { conds: [{ col: "Academie", op: "nempty", val: "" }] }));

    /* Carte (v1 : « Carte des établissements ») */
    if (ok("etablissements", "UAI", "Latitude", "Longitude", "Personnels_formes", "Cible_formation"))
      blocs.push(croise("carte-etabs", "Carte des établissements : personnels formés", E, "UAI", { agg: "sum", col: "Personnels_formes" }, { chart: "points", view: "chart", conds: [{ col: "Cible_formation", op: "gt", val: "0" }], top: 100000 }));

    /* Répartition par fonction (v1 : anneau) */
    if (ok("annuaire", "Fonction")) blocs.push(croise("fonctions", "Personnels formés par fonction", A, "Fonction", { agg: "count" }, { chart: "pie" }));

    /* Progression annuelle (v1) */
    if (ok("stages", "Annee_scolaire", "Statut_du_stage"))
      blocs.push(croise("progression-stages", "Stages clôturés par année scolaire", S, "Annee_scolaire", { agg: "count" }, { chart: "barv", sort: "key", conds: [egal("Statut_du_stage", "Clôturé")] }));
    if (ok("candidats", "Annee_scolaire", "Statut"))
      blocs.push(croise("progression-formes", "Personnels formés par année scolaire", C, "Annee_scolaire", { agg: "count" }, { chart: "barv", sort: "key", conds: [egal("Statut", "Formé")] }));

    /* Objectifs prévisionnels (v1 : « Stages — prévisionnel », « Personnels à former — prévisionnel ») */
    if (ok("objectifs", "Taux_stages", "Annee", "Academie"))
      blocs.push(croise("objectifs-stages", "Réalisation des stages prévus (%)", O, "Academie", { agg: "max", col: "Taux_stages" }, { cols: "Annee", view: "table" }));
    if (ok("objectifs", "Taux_personnels", "Annee", "Academie"))
      blocs.push(croise("objectifs-personnels", "Réalisation des personnels à former prévus (%)", O, "Academie", { agg: "max", col: "Taux_personnels" }, { cols: "Annee", view: "table" }));

    /* Enquêtes (v1 : repère « taux de réponse ») */
    if (ok("stages", "Annee_scolaire", "Taux_de_reponse"))
      blocs.push(croise("reponse-annee", "Taux de réponse moyen aux enquêtes par année scolaire (%)", S, "Annee_scolaire", { agg: "avg", col: "Taux_de_reponse" }, { chart: "barv", sort: "key", conds: [egal("Statut_du_stage", "Clôturé")] }));

    // la table principale du tableau : un bloc sans « source » lit la table des stages
    for (const b of blocs) if (b.source === S) delete b.source;
    return { name: "Pilotage de la formation", filters: [], blocks: blocs };
  }

  Object.assign(window.Socle, { blocsPilotage, TABLEAU_PILOTAGE_ID });
})();
