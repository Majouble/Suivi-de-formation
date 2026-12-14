/* =====================================================================
   Suivi FPGC v2 — règles d'accès : configuration de référence, comparaison, actions
   ---------------------------------------------------------------------
   Contenu repris du widget « Gestion des accès » de la v1 (gestion-acces.js, 1.0.1-alpha.4, spécifié dans
   acces.md), mécanisme repris de PRISME (admin/acces.js) : règles générées, repérées par leur mémo « Socle FPGC »,
   sauvegarde dans Config avant application, restauration, réapplication quand elles ne correspondent plus.
   Apports de la v2 (plan de convergence, décisions du 30/11) :
   - liens à échéance : un lien de recrutement, d'enquête ou personnel n'ouvre plus rien une fois expiré
     (colonnes formules Recrutement_valide, Enquete_valide, Candidats_du_stage.Lien_valide) ;
   - échelon départemental : un compte Utilisateurs d'échelon « Départemental » voit les stages, candidatures et
     personnels de ses départements (Utilisateurs.Departements), avec les droits d'une académie ; un compte
     départemental ne reçoit jamais les droits de toute son académie ;
   - tables du socle : Config (réglages, lecture selon la clé), Formulaires, Administration (propriétaires seuls :
     elle porte la page d'administration).
   Revue du 13/12 (2.0.0-alpha.2) :
   - une candidature déposée par lien ne peut fixer ni un statut retenu, ni un sous-groupe, ni une prolongation du lien
     (une formule d'initialisation ne protège rien : Grist garde la valeur envoyée par le client) ;
   - le lien personnel n'ouvre l'espace (stage, planning, camarades, émargement) qu'une fois la candidature retenue ;
     avant, il ne montre au candidat que sa candidature et l'intitulé du stage ;
   - les clés des liens d'un stage ne sont lues que par les visiteurs du lien correspondant (un candidat ne lit plus la
     clé de l'enquête) ;
   - une note de module ne se dépose que pour l'enquête du stage du lien (colonne pont Stage_de_l_enquete).
   Les noms de tables sont ceux du document (Socle.nomsTables) ; les colonnes citées sont les noms canoniques.
   Chargé par la page d'administration, après commun/socle.js.

   Définit (sur window.Socle) : ACCES = { configurationReference, comparer, actionsApplication, instantane,
     actionsRestauration, verifier, lireRegles, canonPerms, MEMO }.
   ===================================================================== */
(function () {
  "use strict";
  const S = window.Socle;
  const MEMO = "Socle FPGC";
  const CLES = { recrutement: S.LIENS.recrutement.param, satisfaction: S.LIENS.enquete.param, stagiaire: S.LIENS.stagiaire.param };
  // condition « le lien porte une clé non vide » pour chaque type de lien
  const CLE = Object.fromEntries(Object.entries(CLES).map(([type, param]) => [type, `user.LinkKey.${param}`]));
  const COLONNES_CAMARADE_VISIBLES = ["Nom", "Prenom", "Sous_groupe", "Stage"];
  const COLONNE_EMARGEMENT_MODIFIABLE = "Present";
  const PARAMETRES_ACADEMIQUES_V1 = ["formulaireConfig", "satisfactionConfig"];
  // clés de Config lisibles par les visiteurs munis d'une clé de lien valide (pages publiques). « roles » : association
  // des colonnes, sans quoi une page publique écrit sous le nom canonique dans un document aux colonnes renommées.
  const CONFIG_PUBLIQUE = ["general", "pages", "roles", "schema"];
  // statuts d'une candidature pas encore traitée : seuls statuts qu'un dépôt par lien peut fixer
  const STATUTS_EN_ATTENTE = ["Candidat", "Liste d'attente"];
  // colonnes d'un stage qui portent la clé d'un lien (lues par les seuls visiteurs de ce lien)
  const COLONNES_CLE_RECRUTEMENT = ["UUID", "Lien_recrutement", "Formulaire_URL"];
  const COLONNES_CLE_ENQUETE = ["Satisfaction_UUID", "Lien_enquete", "Satisfaction_URL"];
  // colonnes d'une candidature qu'un dépôt par lien laisse vides (affectation et prolongation : décisions du personnel)
  const COLONNES_DECIDEES_PAR_LE_PERSONNEL = ["Sous_groupe", "Lien_expire_le"];
  // clés de Config illisibles par le personnel (sauvegarde des règles)
  const CONFIG_RESERVEE = ["acces"];

  /* ---------- Contexte : ce que le document permet ---------- */
  function contexte(meta, noms) {
    const a = (famille, col) => !!(meta[noms[famille]] && meta[noms[famille]].colonnes[col]);
    return {
      noms,
      a,
      echelon: a("utilisateurs", "Echelon") && a("utilisateurs", "Departements"),
      actif: a("utilisateurs", "Actif"),
      validiteRecrutement: a("stages", "Recrutement_valide"),
      validiteEnquete: a("stages", "Enquete_valide"),
      validiteStagiaire: a("candidats", "Lien_valide"),
      etablissements: !!meta[noms.etablissements] && a("etablissements", "UAI") && a("etablissements", "Code_departement"),
      departements: !!meta[noms.departements] && a("departements", "Code") && a("departements", "Nom"),
    };
  }

  /* ---------- Conditions ---------- */
  function conditions(ctx) {
    const profil = ctx.actif ? "user.Profil.id and user.Profil.Actif" : "user.Profil.id";
    const pasDepartemental = ctx.echelon ? ' and user.Profil.Echelon != "Départemental"' : "";
    const departemental = ctx.echelon ? `${profil} and user.Profil.Echelon == "Départemental" and user.Profil.Departements` : null;
    return {
      owner: "user.Access in [OWNER]",
      national: `${profil} and user.Profil.Est_national`,
      profil,
      // personnel d'académie (jamais un compte départemental, qui n'a que ses départements)
      academie: (col) => `${profil}${pasDepartemental} and rec.${col} == user.Profil.Academie`,
      departement: (col) => (departemental ? `${departemental} and rec.${col} in user.Profil.Departements` : null),
      // chaque attribut exige sa clé : avec une clé vide (?CandidatUUID_=), Grist retrouverait la première ligne dont la
      // clé est vide (candidat ajouté par le personnel, sans lien personnel)
      stagiaire: `${CLE.stagiaire} and user.Stagiaire.id${ctx.validiteStagiaire ? " and user.Stagiaire.Lien_valide" : ""}`,
      recrutement: `${CLE.recrutement} and user.StageRecrutement.id${ctx.validiteRecrutement ? " and user.StageRecrutement.Recrutement_valide" : ""}`,
      satisfaction: `${CLE.satisfaction} and user.StageSatisfaction.id${ctx.validiteEnquete ? " and user.StageSatisfaction.Enquete_valide" : ""}`,
      sansCle: `not (${CLE.recrutement} or ${CLE.satisfaction} or ${CLE.stagiaire})`,
      avecCle: `(${CLE.recrutement} or ${CLE.satisfaction} or ${CLE.stagiaire})`,
      // candidat dont la candidature n'est pas encore traitée (lien personnel pas encore valable pour l'espace)
      enAttente: ctx.validiteStagiaire && ctx.a("candidats", "Statut") ? `${CLE.stagiaire} and user.Stagiaire.id and user.Stagiaire.Statut in ${JSON.stringify(STATUTS_EN_ATTENTE)}` : null,
    };
  }
  const refus = (table) => ({
    label: "Tous les autres",
    formula: "",
    perms: "-CRUD",
    memo: `${MEMO} — accès refusé (table ${table}). Vérifiez que votre adresse de connexion figure dans la table des utilisateurs, ou que le lien utilisé est complet et encore valable.`,
  });
  const memo = (texte) => `${MEMO} — ${texte}`;

  /* ---------- Colonnes pont (les conditions ne suivent pas les références) ---------- */
  function colonnesPont(ctx) {
    const N = ctx.noms;
    const ponts = [
      {
        table: N.utilisateurs,
        col: "Est_national",
        type: "Bool",
        formula: ctx.echelon
          ? '$Echelon == "National" or ($Academie.Academie or "").strip().lower() == "national"'
          : '($Academie.Academie or "").strip().lower() == "national"',
      },
    ];
    const pontAcademie = (famille, viaStage = "$Stage") => ({ table: N[famille], col: "Academie_du_stage", type: `Ref:${N.reference}`, formula: `${viaStage}.Academie_de_formation` });
    const pontDepartement = (famille, viaStage = "$Stage") => ({ table: N[famille], col: "Departement_du_stage", type: "Text", formula: `${viaStage}.Departement_de_formation` });
    for (const f of ["candidats", "intervenants", "planning", "enquete", "emargement"]) {
      ponts.push(pontAcademie(f));
      if (ctx.a("stages", "Departement_de_formation")) ponts.push(pontDepartement(f));
    }
    ponts.push(pontAcademie("logistique", "$Reference_de_stage"));
    if (ctx.a("stages", "Departement_de_formation")) ponts.push(pontDepartement("logistique", "$Reference_de_stage"));
    ponts.push({ table: N.notesModules, col: "Academie_du_stage", type: `Ref:${N.reference}`, formula: "$Enquete.Academie_du_stage" });
    // stage de l'enquête : une note de module ne se dépose que pour l'enquête du stage du lien
    ponts.push({ table: N.notesModules, col: "Stage_de_l_enquete", type: `Ref:${N.stages}`, formula: "$Enquete.Stage" });
    if (ctx.a("stages", "Departement_de_formation"))
      ponts.push({ table: N.notesModules, col: "Departement_du_stage", type: "Text", formula: "$Enquete.Departement_du_stage" });
    if (ctx.etablissements) {
      // nom du département d'un établissement, tel que l'écrit le référentiel des départements (comptes DSDEN) ;
      // à défaut, libellé de l'annuaire de l'éducation
      const nomDep = ctx.departements
        ? (codeExpr) => `d = ${N.departements}.lookupOne(Code=${codeExpr})\nreturn d.Nom if d else None`
        : null;
      ponts.push({
        table: N.etablissements,
        col: "Departement_nom",
        type: "Text",
        formula: nomDep ? `# Nom du département (référentiel des départements). ${MEMO}.\n${nomDep("$Code_departement")}` : `# ${MEMO}.\nreturn $Libelle_departement`,
      });
      if (ctx.a("annuaire", "UAI_etablissement_d_affectation"))
        ponts.push({
          table: N.annuaire,
          col: "Departement_d_affectation",
          type: "Text",
          formula: `# Département de l'établissement d'affectation (règles d'accès, échelon départemental). ${MEMO}.\nif not $UAI_etablissement_d_affectation:\n  return None\ne = ${N.etablissements}.lookupOne(UAI=$UAI_etablissement_d_affectation)\nreturn e.Departement_nom if e else None`,
        });
    }
    return ponts.filter((p) => p.table);
  }

  /* ---------- Configuration de référence ---------- */
  function configurationReference(meta, noms) {
    const ctx = contexte(meta, noms),
      C = conditions(ctx),
      N = noms;
    const owner = () => ({ label: "Propriétaires du document", formula: C.owner, perms: "+CRUD" });
    const national = () => ({ label: "Équipe nationale", formula: C.national, perms: "+CRUD" });
    // personnel d'académie et, s'il existe, personnel départemental, sur les lignes d'un stage
    const personnel = (colAcademie = "Academie_du_stage", colDepartement = "Departement_du_stage", perms = "+CRUD") => {
      const regles = [{ label: "Personnel de l'académie du stage", formula: C.academie(colAcademie), perms }];
      const dep = colDepartement && C.departement(colDepartement);
      if (dep) regles.push({ label: "Personnel départemental (stages de ses départements)", formula: dep, perms });
      return regles;
    };
    const visiteurValide = `(${CLE.recrutement} and user.StageRecrutement.id) or (${CLE.satisfaction} and user.StageSatisfaction.id) or (${CLE.stagiaire} and user.Stagiaire.id)`;
    const T = [];
    const table = (famille, description, rules, extra = {}) => N[famille] && T.push({ tableId: N[famille], famille, description, rules: [...rules, refus(N[famille])], ...extra });

    const cleRecrutementDuStage = `user.LinkKey.${CLES.recrutement} and user.LinkKey.${CLES.recrutement} == rec.UUID`,
      cleEnqueteDuStage = `user.LinkKey.${CLES.satisfaction} and user.LinkKey.${CLES.satisfaction} == rec.Satisfaction_UUID`;
    table(
      "stages",
      "Stages — lecture par lien valide (recrutement, enquête, stagiaire), sinon cloisonnement par académie ou département",
      [
        {
          label: "Visiteur muni d'un lien valide pour ce stage",
          formula:
            `(${cleRecrutementDuStage}${ctx.validiteRecrutement ? " and rec.Recrutement_valide" : ""})` +
            ` or (${cleEnqueteDuStage}${ctx.validiteEnquete ? " and rec.Enquete_valide" : ""})` +
            ` or (${C.stagiaire} and user.Stagiaire.Stage == rec.id)` +
            (C.enAttente ? ` or (${C.enAttente} and user.Stagiaire.Stage == rec.id)` : ""),
          perms: "+R",
        },
        { label: "Propriétaires (hors prévisualisation d'un lien)", formula: `${C.owner} and ${C.sansCle}`, perms: "+CRUD" },
        { label: "Équipe nationale (hors prévisualisation d'un lien)", formula: `${C.national} and ${C.sansCle}`, perms: "+CRUD" },
        ...personnel("Academie_de_formation", ctx.a("stages", "Departement_de_formation") ? "Departement_de_formation" : null).map((r) => ({
          ...r,
          label: `${r.label} (hors prévisualisation d'un lien)`,
          formula: `${r.formula} and ${C.sansCle}`,
        })),
      ],
      {
        // deux jeux de colonnes distincts (Grist n'accepte une colonne que dans un seul jeu de règles de colonnes)
        columnRules: [
          {
            description: `Clé du lien de recrutement (${COLONNES_CLE_RECRUTEMENT.join(", ")}) : illisible des visiteurs d'un autre lien`,
            colIds: (cols) => cols.filter((c) => COLONNES_CLE_RECRUTEMENT.includes(c)),
            rules: [{ label: "Visiteur par lien, hors lien de recrutement de ce stage", formula: `${C.avecCle} and not (${cleRecrutementDuStage})`, perms: "-R", memo: memo("clé du lien de recrutement réservée à ses destinataires") }],
          },
          {
            description: `Clé du lien d'enquête (${COLONNES_CLE_ENQUETE.join(", ")}) : illisible des candidats et des stagiaires (un seul vote par personne ne se garantit pas, la clé ne doit pas circuler)`,
            colIds: (cols) => cols.filter((c) => COLONNES_CLE_ENQUETE.includes(c)),
            rules: [{ label: "Visiteur par lien, hors lien d'enquête de ce stage", formula: `${C.avecCle} and not (${cleEnqueteDuStage})`, perms: "-R", memo: memo("clé du lien d'enquête réservée à ses destinataires") }],
          },
        ],
      },
    );
    table(
      "candidats",
      "Candidatures — dépôt par lien de recrutement valide, lecture de sa ligne et de son sous-groupe par le stagiaire",
      [
        owner(),
        {
          label: "Dépôt de candidature avec le lien de recrutement de ce stage (statut d'attente, sans affectation)",
          formula: [
            `${C.recrutement} and user.StageRecrutement.id == newRec.Stage`,
            ...(ctx.a("candidats", "Statut") ? [`(not newRec.Statut or newRec.Statut in ${JSON.stringify(STATUTS_EN_ATTENTE)})`] : []),
            ...COLONNES_DECIDEES_PAR_LE_PERSONNEL.filter((c) => ctx.a("candidats", c)).map((c) => `not newRec.${c}`),
          ].join(" and "),
          perms: "+C",
        },
        { label: "Stagiaire : sa propre ligne", formula: `${C.stagiaire} and user.Stagiaire.id == rec.id`, perms: "+R" },
        ...(C.enAttente ? [{ label: "Candidat en attente de décision : sa propre candidature (lecture)", formula: `${C.enAttente} and user.Stagiaire.id == rec.id`, perms: "+R" }] : []),
        {
          label: "Stagiaire : camarades de son sous-groupe (colonnes restreintes)",
          formula: `${C.stagiaire} and user.Stagiaire.Sous_groupe and user.Stagiaire.Stage == rec.Stage and user.Stagiaire.Sous_groupe == rec.Sous_groupe`,
          perms: "+R",
        },
        national(),
        ...personnel(),
      ],
      {
        columnRules: [
          {
            description: `Colonnes masquées sur la ligne d'un camarade (toutes sauf ${COLONNES_CAMARADE_VISIBLES.join(", ")})`,
            colIds: (cols) => cols.filter((c) => !COLONNES_CAMARADE_VISIBLES.includes(c)),
            rules: [{ label: "Stagiaire consultant la ligne d'un camarade", formula: `user.Stagiaire.id and rec.id != user.Stagiaire.id`, perms: "-RU", memo: memo("information visible de la seule personne concernée") }],
          },
        ],
      },
    );
    table("intervenants", "Formateurs et intervenants — lecture par les stagiaires du stage", [
      owner(),
      { label: "Stagiaire du stage (lecture)", formula: `${C.stagiaire} and user.Stagiaire.Stage == rec.Stage`, perms: "+R" },
      national(),
      ...personnel(),
    ]);
    table("planning", "Planning — lecture par les stagiaires du stage et par le répondant de l'enquête", [
      owner(),
      { label: "Stagiaire du stage (lecture)", formula: `${C.stagiaire} and user.Stagiaire.Stage == rec.Stage`, perms: "+R" },
      { label: "Répondant de l'enquête du stage (lecture)", formula: `${C.satisfaction} and user.StageSatisfaction.id == rec.Stage`, perms: "+R" },
      national(),
      ...personnel(),
    ]);
    table(
      "emargement",
      "Émargement — le stagiaire lit et coche uniquement sa propre présence",
      [
        owner(),
        { label: "Stagiaire : ses propres lignes", formula: `${C.stagiaire} and user.Stagiaire.id == rec.Candidat and user.Stagiaire.id == newRec.Candidat`, perms: "+RU" },
        national(),
        ...personnel(),
      ],
      {
        columnRules: [
          {
            description: `Colonnes non modifiables par un stagiaire (toutes sauf ${COLONNE_EMARGEMENT_MODIFIABLE})`,
            colIds: (cols) => cols.filter((c) => c !== COLONNE_EMARGEMENT_MODIFIABLE && c !== "Auteur"),
            rules: [{ label: "Stagiaire (hors personnel)", formula: "user.Stagiaire.id and not user.Profil.id and user.Access != OWNER", perms: "-U", memo: memo("un stagiaire ne peut modifier que sa présence") }],
          },
        ],
      },
    );
    table("logistique", "Logistique — personnel uniquement", [owner(), national(), ...personnel()]);
    table("enquete", "Enquête — dépôt anonyme avec un lien d'enquête valide, jamais relue par le public", [
      owner(),
      { label: "Réponse avec le lien d'enquête de ce stage", formula: `${C.satisfaction} and user.StageSatisfaction.id == newRec.Stage`, perms: "+C" },
      national(),
      ...personnel(),
    ]);
    if (meta[N.notesModules])
      table("notesModules", "Notes par module — dépôt avec un lien d'enquête valide, lecture par le personnel", [
        owner(),
        { label: "Réponse avec le lien d'enquête de ce stage", formula: `${C.satisfaction} and user.StageSatisfaction.id == newRec.Stage_de_l_enquete`, perms: "+C" },
        national(),
        ...personnel(),
      ]);
    const indicateursAcademie = ["Cible_formation", "Postes_couverts", "Taux_de_couverture", "Statut_couverture"];
    table(
      "reference",
      "Référentiel — lecture par le personnel et par les visiteurs munis d'un lien valide",
      [
        owner(),
        national(),
        { label: "Personnel répertorié (lecture)", formula: C.profil, perms: "+R-CUD" },
        { label: "Visiteur muni d'un lien valide (lecture)", formula: visiteurValide, perms: "+R-CUD" },
      ],
      {
        columnRules: [
          {
            description: "Indicateurs de pilotage d'une académie : visibles de cette académie et du national seulement",
            colIds: (cols) => cols.filter((c) => indicateursAcademie.includes(c)),
            rules: [
              { label: "Propriétaires", formula: C.owner, perms: "+R" },
              { label: "Équipe nationale", formula: C.national, perms: "+R" },
              { label: "Autre académie, visiteur", formula: "rec.id != user.Profil.Academie", perms: "-R", memo: memo("indicateurs visibles de la seule académie concernée") },
            ],
          },
        ],
      },
    );
    const depAnnuaire = ctx.etablissements && ctx.a("annuaire", "UAI_etablissement_d_affectation") ? C.departement("Departement_d_affectation") : null;
    table("annuaire", "Annuaire — chaque académie (ou département) voit les personnels qui y sont affectés, suppression par le national", [
      owner(),
      national(),
      { label: "Académie : personnels qui y sont affectés", formula: C.academie("Academie_d_affectation"), perms: "+CRU-D" },
      ...(depAnnuaire ? [{ label: "Département : personnels affectés dans ses départements", formula: depAnnuaire, perms: "+CRU-D" }] : []),
    ]);
    table("modules", "Bibliothèque de modules — lecture par le personnel, ajout de modules complémentaires", [
      owner(),
      national(),
      { label: "Personnel : ajout de modules complémentaires", formula: `${C.profil} and newRec.Type == "Complémentaire"`, perms: "+C" },
      { label: "Personnel répertorié (lecture)", formula: C.profil, perms: "+R-CUD" },
    ]);
    table("utilisateurs", "Comptes et périmètres — national uniquement", [owner(), national()]);
    if (meta[N.etablissements])
      table("etablissements", "Établissements — chaque académie lit et actualise les siens", [
        owner(),
        national(),
        ...(ctx.a("etablissements", "Libelle_academie") ? [{ label: "Académie : ses établissements", formula: C.academie("Libelle_academie"), perms: "+CRUD" }] : []),
        ...(C.departement("Departement_nom") ? [{ label: "Département : ses établissements (lecture)", formula: C.departement("Departement_nom"), perms: "+R-CUD" }] : []),
      ]);
    if (ctx.departements)
      table("departements", "Départements — référentiel et indicateurs : chaque académie voit ses départements, une DSDEN les siens", [
        owner(),
        national(),
        { label: "Académie : ses départements (lecture)", formula: C.academie("Academie"), perms: "+R-CUD" },
        ...(C.departement("Nom") ? [{ label: "Département : sa ligne (lecture)", formula: C.departement("Nom"), perms: "+R-CUD" }] : []),
      ]);
    if (meta[N.ciblesFonction])
      table("ciblesFonction", "Cibles par fonction — chaque académie gère les siennes", [owner(), national(), { label: "Académie : ses lignes", formula: C.academie("Academie"), perms: "+CRUD" }]);
    if (meta[N.objectifs])
      table("objectifs", "Objectifs prévisionnels — chaque académie gère les siens, suppression par le national", [
        owner(),
        national(),
        { label: "Académie : ses lignes", formula: C.academie("Academie"), perms: "+CRU-D" },
      ]);
    // tables du socle
    if (meta[S.TABLE_CONFIG])
      T.push({
        tableId: S.TABLE_CONFIG,
        famille: "config",
        description: "Réglages (Config) — propriétaires et national ; lecture par le personnel (sauf sauvegarde des règles) et, pour les réglages des pages publiques, par les visiteurs munis d'un lien valide",
        rules: [
          owner(),
          national(),
          { label: "Personnel : lecture (hors sauvegarde des règles)", formula: `${C.profil} and rec.Cle not in ${JSON.stringify(CONFIG_RESERVEE)}`, perms: "+R-CUD" },
          { label: "Visiteur muni d'un lien valide : réglages des pages publiques", formula: `(${visiteurValide}) and rec.Cle in ${JSON.stringify(CONFIG_PUBLIQUE)}`, perms: "+R-CUD" },
          refus(S.TABLE_CONFIG),
        ],
      });
    if (meta[S.TABLE_FORMULAIRES])
      T.push({
        tableId: S.TABLE_FORMULAIRES,
        famille: "formulaires",
        description: "Formulaires — modifiés par les propriétaires et le national, lus par le personnel et les visiteurs munis d'un lien valide",
        rules: [owner(), national(), { label: "Personnel répertorié (lecture)", formula: C.profil, perms: "+R-CUD" }, { label: "Visiteur muni d'un lien valide (lecture)", formula: visiteurValide, perms: "+R-CUD" }, refus(S.TABLE_FORMULAIRES)],
      });
    if (meta[S.TABLE_ADMIN])
      T.push({ tableId: S.TABLE_ADMIN, famille: "administration", description: "Administration — propriétaires seulement (elle porte la page d'administration)", rules: [owner(), refus(S.TABLE_ADMIN)] });
    // v1 : Parametres_widget reste lisible et modifiable comme avant tant que la v1 est en service
    if (meta.Parametres_widget)
      T.push({
        tableId: "Parametres_widget",
        famille: null,
        description: "Réglages de la v1 (Parametres_widget) — inchangés jusqu'à la bascule",
        rules: [
          owner(),
          national(),
          { label: "Personnel : configuration des formulaires v1 (création)", formula: `${C.profil} and newRec.Cle in ${JSON.stringify(PARAMETRES_ACADEMIQUES_V1)}`, perms: "+C" },
          { label: "Personnel : configuration des formulaires v1 (modification)", formula: `${C.profil} and rec.Cle in ${JSON.stringify(PARAMETRES_ACADEMIQUES_V1)} and newRec.Cle in ${JSON.stringify(PARAMETRES_ACADEMIQUES_V1)}`, perms: "+U" },
          { label: "Personnel : lecture des autres réglages", formula: C.profil, perms: "+R-CUD", memo: memo("réglage commun à toutes les académies") },
          { label: "Visiteur muni d'un lien valide (lecture)", formula: visiteurValide, perms: "+R-CUD" },
          refus("Parametres_widget"),
        ],
      });

    // v1 : préférences du tableau de bord académique (pilotage v1), chaque académie sa ligne, tant que la v1 est en service
    if (meta.Preferences_tableau_bord && meta.Preferences_tableau_bord.colonnes.Academie)
      T.push({
        tableId: "Preferences_tableau_bord",
        famille: null,
        description: "Préférences du tableau de bord de la v1 — chaque académie lit et modifie sa propre ligne",
        rules: [owner(), national(), { label: "Académie : sa propre ligne", formula: C.academie("Academie"), perms: "+RU-CD" }, refus("Preferences_tableau_bord")],
      });

    const userAttributes = [
      { name: "StageRecrutement", tableId: N.stages, charId: `LinkKey.${CLES.recrutement}`, lookupColId: "UUID" },
      { name: "Profil", tableId: N.utilisateurs, charId: "Email", lookupColId: "Email" },
      { name: "Stagiaire", tableId: N.candidats, charId: `LinkKey.${CLES.stagiaire}`, lookupColId: "UUID_personnel" },
      { name: "StageSatisfaction", tableId: N.stages, charId: `LinkKey.${CLES.satisfaction}`, lookupColId: "Satisfaction_UUID" },
    ];
    const document = [{ label: "Tout compte non propriétaire", formula: "user.Access != OWNER", perms: "-CRUDS", memo: memo("seuls les propriétaires ont accès aux tables sans règle propre et à la structure du document") }];
    return { tables: T, userAttributes, document, ponts: colonnesPont(ctx), ctx };
  }

  // Règles proposées pour les tables du document absentes de la référence
  const MODELES_ANNEXES = {
    national: { libelle: "Propriétaires et national uniquement", regles: (t, C) => [{ label: "Propriétaires", formula: C.owner, perms: "+CRUD" }, { label: "Équipe nationale", formula: C.national, perms: "+CRUD" }, refus(t)] },
    lecture: {
      libelle: "Lecture pour tout le personnel, modification par le national",
      regles: (t, C) => [{ label: "Propriétaires", formula: C.owner, perms: "+CRUD" }, { label: "Équipe nationale", formula: C.national, perms: "+CRUD" }, { label: "Personnel répertorié (lecture)", formula: C.profil, perms: "+R-CUD" }, refus(t)],
    },
  };

  /* ---------- Outils (repris de la v1) ---------- */
  const BITS = ["C", "R", "U", "D", "S"];
  function canonPerms(text, bitsDispo = BITS) {
    const t = { all: "+CRUDS", none: "-CRUDS" }[text] || text || "";
    const val = {};
    let mode = "";
    for (const ch of t) {
      if (ch === "+" || ch === "-") mode = ch;
      else if (BITS.includes(ch) && mode) val[ch] = mode;
    }
    const plus = bitsDispo.filter((b) => val[b] === "+").join(""),
      moins = bitsDispo.filter((b) => val[b] === "-").join("");
    return (plus ? "+" + plus : "") + (moins ? "-" + moins : "");
  }
  const bitsPour = (colIds, tableId) => (tableId === "*" ? BITS : colIds === "*" ? ["C", "R", "U", "D"] : ["R", "U"]);
  const normFormula = (f) => String(f || "").replace(/\s+/g, " ").trim();
  const signature = (rules, tableId, colIds) => JSON.stringify(rules.map((r) => [normFormula(r.formula), canonPerms(r.perms, bitsPour(colIds, tableId))]));
  const signatureUA = (ua) => JSON.stringify([ua.name, ua.tableId, ua.charId, ua.lookupColId]);

  async function lireRegles() {
    const [resources, rules] = await Promise.all([Donnees.lire("_grist_ACLResources"), Donnees.lire("_grist_ACLRules")]);
    return { resources: S.enLignes(resources), rules: S.enLignes(rules) };
  }

  /* ---------- Cible complète (tables gérées, colonnes, annexes) et comparaison ---------- */
  function cible(meta, noms, annexes) {
    const ref = configurationReference(meta, noms),
      C = conditions(ref.ctx);
    const colonnesDe = (tableId) => {
      const cols = Object.keys((meta[tableId] || { colonnes: {} }).colonnes);
      for (const p of ref.ponts) if (p.table === tableId && !cols.includes(p.col)) cols.push(p.col);
      return cols.sort();
    };
    const liste = [{ tableId: "*", colIds: "*", rules: ref.document, libelle: "Document entier (filet de sécurité)" }];
    for (const t of ref.tables) {
      if (!meta[t.tableId]) continue;
      liste.push({ tableId: t.tableId, colIds: "*", rules: t.rules, libelle: t.tableId, description: t.description });
      for (const cr of t.columnRules || []) {
        const cols = cr.colIds(colonnesDe(t.tableId));
        if (cols.length) liste.push({ tableId: t.tableId, colIds: cols.join(","), rules: cr.rules, libelle: `${t.tableId} — colonnes`, description: cr.description });
      }
    }
    const gerees = new Set(ref.tables.map((t) => t.tableId));
    const tablesAnnexes = Object.keys(meta)
      .filter((t) => !gerees.has(t) && !t.startsWith("_grist") && !/_summary_/.test(t))
      .sort();
    for (const t of tablesAnnexes) {
      const modele = MODELES_ANNEXES[(annexes || {})[t]] || MODELES_ANNEXES.national;
      liste.push({ tableId: t, colIds: "*", rules: modele.regles(t, C), libelle: t, description: `Table annexe — ${modele.libelle}`, annexe: true });
    }
    return { ref, liste, tablesAnnexes };
  }

  function comparer(meta, noms, acl, annexes) {
    const { ref, liste, tablesAnnexes } = cible(meta, noms, annexes);
    const resById = new Map(acl.resources.map((r) => [r.id, r]));
    const cle = (t, c) => `${t}|${c}`;
    const actuelles = new Map(),
      uaActuels = [];
    for (const r of [...acl.rules].sort((a, b) => (a.rulePos || 0) - (b.rulePos || 0))) {
      if (r.userAttributes) {
        try {
          uaActuels.push({ ...JSON.parse(r.userAttributes), _id: r.id });
        } catch (_) {
          uaActuels.push({ name: "?", _id: r.id });
        }
        continue;
      }
      const res = resById.get(r.resource);
      if (!res || !res.tableId) continue;
      const k = cle(res.tableId, res.colIds);
      if (!actuelles.has(k)) actuelles.set(k, { res, rules: [] });
      actuelles.get(k).rules.push(r);
    }
    const tablesCible = new Set(liste.map((c) => c.tableId));
    const comparaisons = liste.map((c) => {
      const act = actuelles.get(cle(c.tableId, c.colIds));
      const actRegles = act ? act.rules.map((r) => ({ formula: r.aclFormula, perms: r.permissionsText, memo: r.memo })) : [];
      const identique = act && signature(actRegles, c.tableId, c.colIds) === signature(c.rules, c.tableId, c.colIds);
      return { ...c, actuelles: actRegles, statut: identique ? "ok" : act ? "diff" : "nouveau" };
    });
    const clesCible = new Set(liste.map((c) => cle(c.tableId, c.colIds)));
    const aRetirer = [];
    for (const [k, v] of actuelles) if (!clesCible.has(k) && tablesCible.has(v.res.tableId)) aRetirer.push({ tableId: v.res.tableId, colIds: v.res.colIds, actuelles: v.rules });
    const uaCible = new Set(ref.userAttributes.map(signatureUA)),
      uaAct = new Set(uaActuels.map(signatureUA));
    const uaIdentiques = uaCible.size === uaAct.size && [...uaCible].every((s) => uaAct.has(s));
    const pontsACreer = ref.ponts.filter((p) => meta[p.table] && !meta[p.table].colonnes[p.col]);
    const pontsAModifier = ref.ponts.filter((p) => {
      const c = meta[p.table] && meta[p.table].colonnes[p.col];
      return c && (c.type !== p.type || !c.isFormula || normFormula(c.formula) !== normFormula(p.formula));
    });
    const aJour = uaIdentiques && !aRetirer.length && comparaisons.every((c) => c.statut === "ok") && !pontsACreer.length && !pontsAModifier.length;
    return { ref, liste, comparaisons, aRetirer, uaActuels, uaIdentiques, pontsACreer, pontsAModifier, tablesAnnexes, aJour };
  }

  // Actions pour passer de l'état actuel à la cible (un seul lot : Grist valide tout ou refuse tout)
  function actionsApplication(acl, plan) {
    const { resources, rules } = acl;
    const tablesCible = new Set(plan.liste.map((c) => c.tableId));
    const actions = [];
    for (const p of plan.pontsACreer) actions.push(["AddColumn", p.table, p.col, { type: p.type, isFormula: true, formula: p.formula }]);
    for (const p of plan.pontsAModifier) actions.push(["ModifyColumn", p.table, p.col, { type: p.type, isFormula: true, formula: p.formula }]);
    const resGerees = resources.filter((r) => r.tableId && tablesCible.has(r.tableId));
    const idsResGerees = new Set(resGerees.map((r) => r.id));
    const reglesARetirer = rules.filter((r) => idsResGerees.has(r.resource) || r.userAttributes).map((r) => r.id);
    if (reglesARetirer.length) actions.push(["BulkRemoveRecord", "_grist_ACLRules", reglesARetirer]);
    const resDoc = resources.find((r) => r.tableId === "*" && r.colIds === "*");
    const resASupprimer = resGerees.filter((r) => r !== resDoc).map((r) => r.id);
    if (resASupprimer.length) actions.push(["BulkRemoveRecord", "_grist_ACLResources", resASupprimer]);
    const idRes = new Map(),
      nouvelles = [];
    let neg = -1;
    if (resDoc) idRes.set("*|*", resDoc.id);
    for (const c of plan.liste) {
      const k = `${c.tableId}|${c.colIds}`;
      if (idRes.has(k)) continue;
      idRes.set(k, neg);
      nouvelles.push({ id: neg, tableId: c.tableId, colIds: c.colIds });
      neg -= 1;
    }
    if (nouvelles.length)
      actions.push(["BulkAddRecord", "_grist_ACLResources", nouvelles.map((r) => r.id), { tableId: nouvelles.map((r) => r.tableId), colIds: nouvelles.map((r) => r.colIds) }]);
    const conservees = rules.filter((r) => !reglesARetirer.includes(r.id));
    let pos = Math.max(0, ...conservees.map((r) => Number(r.rulePos) || 0).filter((n) => Number.isFinite(n))) + 1;
    const lignes = [];
    for (const ua of plan.ref.userAttributes)
      lignes.push({ resource: idRes.get("*|*"), aclFormula: "", permissionsText: "", rulePos: pos++, memo: "", userAttributes: JSON.stringify({ name: ua.name, tableId: ua.tableId, lookupColId: ua.lookupColId, charId: ua.charId }) });
    for (const c of plan.liste)
      for (const r of c.rules) lignes.push({ resource: idRes.get(`${c.tableId}|${c.colIds}`), aclFormula: r.formula, permissionsText: r.perms, rulePos: pos++, memo: r.memo || "", userAttributes: "" });
    actions.push([
      "BulkAddRecord",
      "_grist_ACLRules",
      lignes.map((_, i) => -(i + 1)),
      {
        resource: lignes.map((l) => l.resource),
        aclFormula: lignes.map((l) => l.aclFormula),
        permissionsText: lignes.map((l) => l.permissionsText),
        rulePos: lignes.map((l) => l.rulePos),
        memo: lignes.map((l) => l.memo),
        userAttributes: lignes.map((l) => l.userAttributes),
      },
    ]);
    return { actions, stats: { reglesRetirees: reglesARetirer.length, reglesAjoutees: lignes.length, ponts: plan.pontsACreer.length + plan.pontsAModifier.length } };
  }

  // Copie restaurable des règles actuelles
  function instantane(acl) {
    const { resources, rules } = acl;
    return {
      date: new Date().toISOString(),
      resources: resources.filter((r) => r.tableId).map((r) => ({ id: r.id, tableId: r.tableId, colIds: r.colIds })),
      rules: rules
        .filter((r) => resources.some((res) => res.id === r.resource && res.tableId))
        .map((r) => ({ resource: r.resource, aclFormula: r.aclFormula || "", permissionsText: r.permissionsText || "", rulePos: r.rulePos, memo: r.memo || "", userAttributes: r.userAttributes || "" })),
    };
  }
  function actionsRestauration(acl, sauvegarde) {
    const { resources, rules } = acl;
    const actions = [];
    const resASupprimer = resources.filter((r) => r.tableId).map((r) => r.id);
    const reglesASupprimer = rules.filter((r) => resASupprimer.includes(r.resource)).map((r) => r.id);
    if (reglesASupprimer.length) actions.push(["BulkRemoveRecord", "_grist_ACLRules", reglesASupprimer]);
    if (resASupprimer.length) actions.push(["BulkRemoveRecord", "_grist_ACLResources", resASupprimer]);
    const map = new Map();
    sauvegarde.resources.forEach((r, i) => map.set(r.id, -(i + 1)));
    if (sauvegarde.resources.length)
      actions.push(["BulkAddRecord", "_grist_ACLResources", sauvegarde.resources.map((r) => map.get(r.id)), { tableId: sauvegarde.resources.map((r) => r.tableId), colIds: sauvegarde.resources.map((r) => r.colIds) }]);
    const rs = sauvegarde.rules.filter((r) => map.has(r.resource));
    if (rs.length)
      actions.push([
        "BulkAddRecord",
        "_grist_ACLRules",
        rs.map((_, i) => -(i + 1)),
        { resource: rs.map((r) => map.get(r.resource)), aclFormula: rs.map((r) => r.aclFormula), permissionsText: rs.map((r) => r.permissionsText), rulePos: rs.map((r) => r.rulePos), memo: rs.map((r) => r.memo), userAttributes: rs.map((r) => r.userAttributes) },
      ]);
    return actions;
  }

  /* ---------- Vérifications préalables ---------- */
  // niveau : ok | attention (n'empêche pas d'appliquer) | bloquant
  async function verifier(m, plan) {
    const meta = m.meta,
      N = m.noms,
      verifs = [];
    const add = (niveau, titre, detail = "") => verifs.push({ niveau, titre, detail });
    const requises = ["stages", "candidats", "utilisateurs", "reference"].filter((f) => !meta[N[f]]);
    if (requises.length) add("bloquant", "Tables indispensables absentes", requises.map((f) => N[f]).join(", "));
    else add("ok", "Tables indispensables présentes");
    const refAca = [["utilisateurs", "Academie"], ["stages", "Academie_de_formation"], ["annuaire", "Academie_d_affectation"]];
    for (const [f, c] of refAca) {
      const col = meta[N[f]] && meta[N[f]].colonnes[c];
      if (col && col.type !== `Ref:${N.reference}`)
        add("bloquant", `${N[f]}.${c} n'est pas une référence vers ${N.reference}`, `Type actuel : ${col.type}. Les règles comparent des identifiants : convertir la colonne dans Grist avant d'appliquer.`);
    }
    // colonnes citées par les règles
    const absentes = new Set();
    for (const c of plan.liste) {
      if (c.tableId === "*" || !meta[c.tableId]) continue;
      for (const r of c.rules) {
        const re = /\b(?:rec|newRec)\.([A-Za-z_]\w*)/g;
        let x;
        while ((x = re.exec(r.formula || ""))) {
          if (x[1] === "id") continue;
          const prevu = plan.ref.ponts.some((p) => p.table === c.tableId && p.col === x[1]);
          if (!meta[c.tableId].colonnes[x[1]] && !prevu) absentes.add(`${c.tableId}.${x[1]}`);
        }
      }
    }
    for (const ua of plan.ref.userAttributes) if (meta[ua.tableId] && !meta[ua.tableId].colonnes[ua.lookupColId]) absentes.add(`${ua.tableId}.${ua.lookupColId}`);
    if (absentes.size) add("bloquant", "Colonnes utilisées par les règles mais absentes du document", [...absentes].join(", ") + ". Lancer d'abord l'installation (onglet Installation).");
    else add("ok", "Toutes les colonnes utilisées par les règles existent");
    const ctx = plan.ref.ctx;
    if (!ctx.validiteRecrutement || !ctx.validiteEnquete || !ctx.validiteStagiaire)
      add("attention", "Liens sans date d'expiration", "Colonnes de validité absentes (Recrutement_valide, Enquete_valide, Lien_valide) : les liens restent valables sans limite. Lancer l'installation pour les créer, puis réappliquer.");
    else add("ok", "Liens à échéance : les règles exigent un lien valide");
    if (!ctx.echelon) add("attention", "Échelon départemental non disponible", "Colonnes Utilisateurs.Echelon et Departements absentes : lancer l'installation.");
    // comptes
    if (meta[N.utilisateurs]) {
      const users = await m.lireSiPresente("utilisateurs"),
        refs = await m.lireSiPresente("reference");
      const nationaux = new Set(refs.filter((r) => String(r.Academie || "").trim().toLowerCase() === "national").map((r) => r.id));
      const nat = users.filter((u) => u.Email && (u.Echelon === "National" || nationaux.has(u.Academie)));
      if (!nat.length) add("attention", "Aucun compte national", "Les propriétaires gardent l'accès, mais personne d'autre n'aura la vue nationale.");
      else add("ok", `${users.length} compte(s) répertorié(s), dont ${nat.length} national(aux)`);
      const deps = users.filter((u) => u.Echelon === "Départemental");
      const depsVides = deps.filter((u) => !u.Departements || (Array.isArray(u.Departements) && u.Departements.length <= 1));
      if (deps.length) add(depsVides.length ? "attention" : "ok", `${deps.length} compte(s) départemental(aux)`, depsVides.length ? `Sans département indiqué (ne verront rien) : ${depsVides.map((u) => u.Email).join(", ")}` : "");
      const sansAcad = users.filter((u) => u.Email && !u.Academie && u.Echelon !== "National");
      if (sansAcad.length) add("attention", `${sansAcad.length} compte(s) sans académie`, `Ne verront aucun stage : ${sansAcad.map((u) => u.Email).join(", ")}`);
    }
    if (!meta[S.TABLE_CONFIG]) add("attention", "Table Config absente", "La sauvegarde des règles avant application n'est possible qu'avec la table Config (onglet Installation).");
    return verifs;
  }

  S.ACCES = { MEMO, MODELES_ANNEXES, configurationReference, comparer, actionsApplication, instantane, actionsRestauration, verifier, lireRegles, canonPerms, bitsPour };
})();
