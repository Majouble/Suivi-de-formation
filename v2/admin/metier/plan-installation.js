/* =====================================================================
   Suivi FPGC v2 — plan d'installation d'un document
   ---------------------------------------------------------------------
   Mécanisme repris de PRISME (admin/metier/plan-installation.js) : ce qu'il faut créer pour qu'un document respecte le
   socle. planInstallation(contexte) renvoie la liste des étapes à proposer, chacune
   { id, groupe, titre, detail, actions, coche, manuel } ; rien n'est appliqué. L'administrateur coche les étapes,
   appliquer() les exécute une par une. Dans un document existant, rien n'est renommé ni supprimé, et aucun type de
   colonne n'est changé : un type différent est signalé (étape « manuel », sans action), à corriger dans Grist.
   Contexte : { meta, config } (Socle.lireMeta, Socle.lireConfig), plus les données utiles aux recopies
   (parametresV1 : lignes de Parametres_widget ; stages : lignes de la table des stages).
   Chargé par la page d'administration seulement, après commun/socle.js.

   Définit (sur window.Socle) : planInstallation, appliquer, descriptionColonne, REPRISE_PAGES_V1.
   Utilise (window.Socle) : TABLES, COLONNES, nomsTables, general, associations, typeAttendu, formuleDe, actionConfig,
     lireConfig, json, TABLE_CONFIG, TABLE_ADMIN, TABLE_FORMULAIRES.
   Utilise aussi : Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const S = window.Socle;

  // Description Grist d'une colonne attendue (AddColumn) : type réel, formule ou formule d'initialisation, choix
  function descriptionColonne(definition, contexte, famille) {
    const type = S.typeAttendu(definition, contexte.noms);
    const description = { type, isFormula: false, formula: "" };
    if (definition.formule) {
      description.isFormula = true;
      description.formula = S.formuleDe(definition.formule, contexte, famille);
    } else if (definition.init) {
      description.formula = S.formuleDe(definition.init, contexte, famille);
    }
    const options = {};
    if (definition.choix) options.choices = definition.choix;
    // couleurs des choix (repères bon / à surveiller / critique) : reprises par le tableau de bord
    if (definition.couleurs) options.choiceOptions = Object.fromEntries(Object.entries(definition.couleurs).map(([k, c]) => [k, { fillColor: c }]));
    if (/^Taux_/.test(definition.id)) Object.assign(options, { decimals: 1, maxDecimals: 1 });
    if (Object.keys(options).length) description.widgetOptions = S.json(options);
    return description;
  }

  // Clés pageId… de la v1 (Parametres_widget) → clé « pages » de Config
  const REPRISE_PAGES_V1 = {
    pageIdFormulairePublic: "recrutement",
    pageIdEspaceStagiaire: "stagiaire",
    pageIdEnqueteSatisfaction: "enquete",
    pageIdDonneesPersonnelles: "donneesPersonnelles",
    pageIdGestionStage: "gestion",
    pageIdAnnuaireFPGC: "annuaire",
    pageIdBDStages: "stages",
    pageIdPilotageAcademique: "tableauDeBord",
    pageIdPilotageNational: "tableauDeBordNational",
  };

  const MARQUE_FORMULE = "Socle FPGC v2";

  function planInstallation(contexte) {
    const { meta, config } = contexte;
    const reglages = S.general(config);
    const noms = S.nomsTables(reglages);
    const pages = (config && config.valeurs && config.valeurs.pages) || {};
    // numéros de pages repris de la v1 (Parametres_widget) : connus dès maintenant pour les formules des liens
    const v1 = Object.fromEntries((contexte.parametresV1 || []).map((p) => [p.Cle, p.Valeur]));
    const pagesV1 = {};
    for (const [cleV1, cle] of Object.entries(REPRISE_PAGES_V1)) {
      const n = parseInt(v1[cleV1], 10);
      if (n > 0 && !pages[cle]) pagesV1[cle] = n;
    }
    const ctx = { noms, general: reglages, formation: S.formation(config), pages: { ...pages, ...pagesV1 } };
    const etapes = [];
    const ajouter = (etape) => etapes.push({ coche: true, manuel: false, actions: [], ...etape });
    const tablesCreees = new Set();

    /* 1. Tables techniques : Config, Administration, Formulaires (sans page, comme dans PRISME) */
    for (const famille of ["config", "administration", "formulaires"]) {
      const nom = noms[famille],
        colonnes = S.COLONNES[famille];
      if (!meta[nom]) {
        tablesCreees.add(famille);
        ajouter({
          id: `table-${nom}`,
          groupe: "Tables du socle",
          titre: `Créer la table ${nom}`,
          detail: S.TABLES[famille].libelle,
          actions: [
            ["AddRawTable", nom],
            ...colonnes.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx, famille)]),
            ["RemoveColumn", nom, "A"],
            ["RemoveColumn", nom, "B"],
            ["RemoveColumn", nom, "C"],
          ],
        });
      } else {
        const manquantes = colonnes.filter((c) => !meta[nom].colonnes[c.id]);
        if (manquantes.length)
          ajouter({
            id: `cols-${nom}`,
            groupe: "Tables du socle",
            titre: `Compléter la table ${nom}`,
            detail: manquantes.map((c) => c.id).join(", "),
            actions: manquantes.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx, famille)]),
          });
      }
    }

    /* 2. Tables métier : créées seulement dans un document vierge (avec leur page) ; sinon colonnes manquantes */
    const assoc = S.associations(meta, config);
    // ordre de création : une colonne formule n'est créée qu'après les colonnes qu'elle lit (indicateurs agrégés
    // des académies, départements et objectifs après ceux des établissements et des stages)
    const ORDRE_FIN = ["etablissements", "departements", "reference", "objectifs"];
    const familles = Object.keys(S.TABLES).filter((f) => !ORDRE_FIN.includes(f)).concat(ORDRE_FIN);
    // une formule qui lit une table absente du document n'est pas proposée (elle serait en erreur) ; une table dont la
    // création n'est pas cochée d'office (document qui n'est pas neuf) ne compte pas comme prévue
    const tablesPrevues = () =>
      new Set([...Object.keys(meta), ...etapes.filter((e) => e.coche).flatMap((e) => e.actions.filter((a) => a[0] === "AddRawTable" || a[0] === "AddTable").map((a) => a[1]))]);
    const tablesLues = (formule) => Object.entries(noms).filter(([, nom]) => formule.includes(`${nom}.lookup`)).map(([, nom]) => nom);
    // colonnes formules à ne pas créer (elles seraient en erreur) : celles qui lisent une table absente du document (ni
    // prévue par une étape cochée), puis celles qui lisent une colonne ainsi écartée de la même table
    function ecarterSansSource(candidates, famille) {
      const prevues = tablesPrevues(),
        formule = (c) => S.formuleDe(c.formule, ctx, famille),
        raisons = new Map();
      for (const c of candidates.filter((x) => x.formule)) {
        const manquantes = tablesLues(formule(c)).filter((x) => !prevues.has(x));
        if (manquantes.length) raisons.set(c.id, `table ${manquantes.join(", ")} absente`);
      }
      for (let change = true; change; ) {
        change = false;
        for (const c of candidates.filter((x) => x.formule && !raisons.has(x.id))) {
          const lue = [...raisons.keys()].find((id) => new RegExp(`\\$${id}\\b`).test(formule(c)));
          if (!lue) continue;
          raisons.set(c.id, `lit ${lue}`);
          change = true;
        }
      }
      return { aCreer: candidates.filter((c) => !raisons.has(c.id)), sansSource: [...raisons].map(([id, r]) => `${id} (${r})`) };
    }
    const signalerSansSource = (nom, sansSource) => {
      if (!sansSource.length) return;
      ajouter({
        id: `sans-source-${nom}`,
        groupe: "À vérifier",
        manuel: true,
        coche: false,
        titre: `${nom} : ${sansSource.length} indicateur${sansSource.length > 1 ? "s" : ""} non créé${sansSource.length > 1 ? "s" : ""}`,
        detail: `${sansSource.join(" ; ")}. Ils seront proposés quand la table existera.`,
      });
    };
    for (const famille of familles) {
      const t = S.TABLES[famille];
      if (t.technique) continue;
      const nom = noms[famille],
        definitions = S.COLONNES[famille];
      if (!meta[nom] && t.creerAuto) {
        // référentiel créé par le socle (sans page, comme les tables techniques), puis rempli (étape « Données ») ;
        // un indicateur qui lit une table absente n'est pas créé (il serait en erreur) : proposé quand elle existera
        const { aCreer: lisibles, sansSource } = ecarterSansSource(definitions, famille);
        signalerSansSource(nom, sansSource);
        tablesCreees.add(famille);
        ajouter({
          id: `table-${nom}`,
          groupe: "Tables du suivi",
          titre: `Créer la table ${nom}`,
          detail: t.libelle,
          actions: [
            ["AddRawTable", nom],
            ...lisibles.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx, famille)]),
            ["RemoveColumn", nom, "A"],
            ["RemoveColumn", nom, "B"],
            ["RemoveColumn", nom, "C"],
          ],
        });
        continue;
      }
      if (!meta[nom]) {
        ajouter({
          id: `table-${nom}`,
          groupe: "Tables du suivi",
          titre: `Créer la table ${nom}`,
          detail: `${t.libelle} — absente du document. À ne créer que pour un document neuf : si la table existe sous un autre nom, indiquez ce nom dans la carte « Noms des tables ».`,
          coche: false,
          actions: [
            ["AddTable", nom, definitions.map((c) => ({ id: c.id, ...descriptionColonne(c, ctx, famille), widgetOptions: undefined }))],
            ...definitions.filter((c) => c.choix).map((c) => ["ModifyColumn", nom, c.id, { widgetOptions: S.json({ choices: c.choix }) }]),
          ],
        });
        continue;
      }
      const { aCreer, sansSource } = ecarterSansSource(
        definitions.filter((c) => c.creer && !assoc[famille][c.id].col),
        famille,
      );
      signalerSansSource(nom, sansSource);
      if (aCreer.length)
        ajouter({
          id: `cols-${nom}`,
          groupe: "Colonnes du suivi",
          titre: `Ajouter ${aCreer.length} colonne${aCreer.length > 1 ? "s" : ""} à ${nom}`,
          detail: aCreer.map((c) => c.id + (c.libelle ? ` (${c.libelle})` : "")).join(", "),
          actions: aCreer.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx, famille)]),
        });
      // formules du socle dépassées (lien d'une page créée depuis, durée de validité changée, correctif du socle) :
      // colonnes formules et formules d'initialisation (Auteur) qui portent la marque du socle ou le texte exact d'une
      // version précédente ; une formule retouchée à la main dans Grist (sans la marque) n'est jamais remplacée
      const formuleAttendue = (c) => S.formuleDe(c.formule || c.init, ctx, famille);
      const ancienneInit = (c, texte) => !!c.init && ((S.FORMULES_INIT_ANCIENNES || {})[String(c.init).slice(1)] || []).includes(texte);
      const aJour = definitions.filter((c) => {
        const a = assoc[famille][c.id];
        if (!a.col || !(c.formule || (c.init && String(c.init).startsWith("@")))) return false;
        const colMeta = meta[nom].colonnes[a.col];
        if (!!c.formule !== !!colMeta.isFormula || !colMeta.formula || colMeta.formula === formuleAttendue(c)) return false;
        return colMeta.formula.includes(MARQUE_FORMULE) || ancienneInit(c, colMeta.formula);
      });
      if (aJour.length)
        ajouter({
          id: `formules-${nom}`,
          groupe: "Colonnes du suivi",
          titre: `Mettre à jour ${aJour.length} formule${aJour.length > 1 ? "s" : ""} de ${nom}`,
          detail: aJour.map((c) => c.id + (c.init ? " (formule d'initialisation)" : "")).join(", "),
          actions: aJour.map((c) => ["ModifyColumn", nom, assoc[famille][c.id].col, { formula: formuleAttendue(c) }]),
        });
      // types différents : à corriger dans Grist (jamais par l'installation)
      const ecarts = definitions.filter((c) => assoc[famille][c.id].ecart);
      if (ecarts.length)
        ajouter({
          id: `types-${nom}`,
          groupe: "À corriger dans Grist",
          manuel: true,
          coche: false,
          titre: `${nom} : ${ecarts.length} colonne${ecarts.length > 1 ? "s" : ""} d'un autre type que celui attendu`,
          detail:
            ecarts.map((c) => `${assoc[famille][c.id].col} (${assoc[famille][c.id].ecart})`).join(" ; ") +
            ". Dans Grist : cliquer sur la colonne, panneau de droite, « Type de colonne ». Vérifier ensuite quelques valeurs converties.",
        });
      // colonnes attendues absentes que l'installation ne crée pas : signalées
      const absentes = definitions.filter((c) => !c.creer && !assoc[famille][c.id].col && !c.formule);
      if (absentes.length)
        ajouter({
          id: `absentes-${nom}`,
          groupe: "À vérifier",
          manuel: true,
          coche: false,
          titre: `${nom} : ${absentes.length} colonne${absentes.length > 1 ? "s" : ""} du v17 absente${absentes.length > 1 ? "s" : ""}`,
          detail:
            absentes.map((c) => c.id).join(", ") +
            ". Les widgets fonctionnent sans elles, mais les informations correspondantes ne sont ni lues ni enregistrées. Si elles existent sous un autre nom : carte « Association des colonnes ».",
        });
    }

    /* 3. Réglages : reprise de Parametres_widget (v1) dans Config */
    const valeurs = (config && config.valeurs) || {};
    if (!valeurs.general) {
      const reglagesInitiaux = { ...S.DEFAUTS_GENERAL };
      if (v1.dechargeUrl) reglagesInitiaux.lienDecharge = String(v1.dechargeUrl);
      if (v1.baseUrlDocument) reglagesInitiaux.urlDocument = String(v1.baseUrlDocument);
      ajouter({
        id: "config-general",
        groupe: "Réglages",
        titre: "Enregistrer les réglages généraux",
        detail: `Validité des liens après le stage : ${reglagesInitiaux.joursLienApresStage} jours.${v1.dechargeUrl ? " Lien de décharge repris de la v1." : ""}${v1.baseUrlDocument ? " Adresse du document reprise de la v1." : ""}`,
        configCle: "general",
        configValeur: reglagesInitiaux,
      });
    }
    if (Object.keys(pagesV1).length)
      ajouter({
        id: "config-pages",
        groupe: "Réglages",
        titre: "Reprendre les numéros de pages de la v1",
        detail: Object.entries(pagesV1)
          .map(([c, n]) => `${c} : page ${n}`)
          .join(", ") + ". Ils servent aux liens calculés par Grist (recrutement, enquête, espace stagiaire).",
        configCle: "pages",
        configValeur: { ...pages, ...pagesV1 },
      });
    // tableau de bord « Pilotage de la formation » (reprise du pilotage académique de la v1) : ajouté au tableau de bord
    // commun s'il n'y figure pas encore ; ses blocs dépendent des colonnes d'indicateurs créées ci-dessus
    const tdb = valeurs.tableau_de_bord || { tableaux: [] };
    if (meta[noms.stages] && S.blocsPilotage && !(tdb.tableaux || []).some((t) => t.id === S.TABLEAU_PILOTAGE_ID)) {
      const prevues = new Set([...Object.keys(meta), ...etapes.flatMap((e) => e.actions.filter((a) => a[0] === "AddRawTable" || a[0] === "AddTable").map((a) => a[1]))]);
      const colonnesPrevues = (famille) => {
        const nom = noms[famille],
          cols = new Set(Object.keys((meta[nom] || { colonnes: {} }).colonnes));
        for (const e of etapes) for (const a of e.actions) if (a[0] === "AddColumn" && a[1] === nom) cols.add(a[2]);
        for (const [canon, x] of Object.entries(assoc[famille] || {})) if (x.col) cols.add(canon);
        return cols;
      };
      const blocs = S.blocsPilotage(noms, (f) => prevues.has(noms[f]), (f, c) => colonnesPrevues(f).has(c));
      const tableau = { id: S.TABLEAU_PILOTAGE_ID, nom: "Pilotage de la formation", table: noms.stages, brouillon: blocs, publie: blocs, publie_le: new Date().toISOString() };
      ajouter({
        id: "config-tableau-de-bord",
        groupe: "Réglages",
        titre: `Ajouter le tableau « Pilotage de la formation » (${blocs.blocks.length} blocs)`,
        detail: "Reprise du pilotage académique de la v1 : chiffres clés, couverture des postes par département et par académie, carte des établissements, formés par fonction, progression annuelle, objectifs prévisionnels, réponse aux enquêtes. Chaque compte n'y voit que son périmètre. Modifiable dans l'onglet Tableau de bord.",
        configCle: "tableau_de_bord",
        configValeur: { ...tdb, tableaux: [tableau, ...(tdb.tableaux || [])] },
      });
    }
    if (!valeurs.acces && (v1.aclSauvegarde || v1.aclTablesAnnexes))
      ajouter({
        id: "config-acces",
        groupe: "Réglages",
        titre: "Reprendre la sauvegarde des règles d'accès et le choix des tables annexes",
        detail: "Réglages du widget « Gestion des accès » de la v1.",
        configCle: "acces",
        configValeur: {
          sauvegarde: v1.aclSauvegarde ? safeJSON(v1.aclSauvegarde) : null,
          tablesAnnexes: v1.aclTablesAnnexes ? safeJSON(v1.aclTablesAnnexes) : {},
        },
      });

    /* 4. Données : configuration des formulaires par stage, échelon des comptes */
    const stagesNom = noms.stages;
    const aColonne = (famille, c) => !!(assoc[famille][c] && assoc[famille][c].col);
    const stages = contexte.stages || [];
    for (const [cleV1, colonne, libelle] of [
      ["formulaireConfig", "Config_recrutement", "du recrutement"],
      ["satisfactionConfig", "Config_enquete", "de l'enquête"],
    ]) {
      const objet = safeJSON(v1[cleV1]);
      if (!objet || typeof objet !== "object") continue;
      const aRecopier = stages.filter((s) => objet[s.id] && !s[colonne]);
      if (!aRecopier.length) continue;
      const colonnePrevue = aColonne("stages", colonne) || etapes.some((e) => e.id === `cols-${stagesNom}`);
      if (!colonnePrevue) continue;
      ajouter({
        id: `recopie-${colonne}`,
        groupe: "Données",
        titre: `Recopier la configuration ${libelle} dans chaque stage (${aRecopier.length} stage${aRecopier.length > 1 ? "s" : ""})`,
        detail: `Aujourd'hui dans Parametres_widget (« ${cleV1} », un seul objet pour tous les stages). Chaque stage reçoit sa partie dans la colonne ${colonne} : une académie ne peut plus modifier la configuration d'une autre. La v1 continue de lire Parametres_widget.`,
        actions: aRecopier.map((s) => ["UpdateRecord", stagesNom, s.id, { [colonne]: JSON.stringify(objet[s.id]) }]),
      });
    }
    // référentiel des départements : rempli à partir du fond de carte (commun/geo.js), rattaché aux académies du
    // référentiel par leur nom (Caen et Rouen → Normandie : départ tranché par la liste Departements de l'académie)
    const departementsPrevu = !!meta[noms.departements] || tablesCreees.has("departements");
    if (departementsPrevu && window.Geo && !(contexte.departements || []).length) {
      const G = window.Geo;
      const refs = (contexte.references || []).filter((r) => r.Academie);
      const academieDe = (code) => {
        const aca = G.DEP_ACA[code];
        const candidates = refs.filter((r) => G.acaKey(r.Academie) === aca || S.normaliser(r.Academie) === S.normaliser(aca));
        if (candidates.length <= 1) return candidates[0] ? candidates[0].id : null;
        const code3 = code.padStart(3, "0");
        const parListe = candidates.find((r) => new RegExp(`\\b0?${code}\\b|\\b${code3}\\b`, "i").test(String(r.Departements || "")));
        return (parListe || candidates[0]).id;
      };
      const codes = Object.keys(G.DEP_NAMES).sort();
      const sansAcademie = codes.filter((c) => !academieDe(c));
      ajouter({
        id: "departements-remplir",
        groupe: "Données",
        titre: `Remplir le référentiel des départements (${codes.length})`,
        detail: `Codes et noms du fond de carte, rattachés aux académies du référentiel.${sansAcademie.length ? ` Sans académie reconnue : ${sansAcademie.map((c) => G.DEP_NAMES[c]).join(", ")} (à compléter à la main).` : ""} Sert aux comptes départementaux (DSDEN) et aux indicateurs par département.`,
        actions: [
          ...codes.map((c) => ["AddRecord", noms.departements, null, { Code: c.padStart(3, "0"), Nom: G.DEP_NAMES[c], Academie: academieDe(c) }]),
          // mêmes noms proposés dans la liste des départements des comptes (DSDEN) ; les autres options de la colonne
          // (couleurs, alignement…) sont gardées
          ...(aColonne("utilisateurs", "Departements") || etapes.some((e) => e.actions.some((a) => a[0] === "AddColumn" && a[1] === noms.utilisateurs && a[2] === "Departements"))
            ? [["ModifyColumn", noms.utilisateurs, assoc.utilisateurs.Departements.col || "Departements", { widgetOptions: S.json({ ...optionsColonne(meta, noms.utilisateurs, assoc.utilisateurs.Departements.col), choices: codes.map((c) => G.DEP_NAMES[c]) }) }]]
            : []),
        ],
      });
    }
    const utilisateurs = contexte.utilisateurs || [];
    const echelonPrevu = aColonne("utilisateurs", "Echelon") || etapes.some((e) => e.id === `cols-${noms.utilisateurs}`);
    const actifPrevu = aColonne("utilisateurs", "Actif") || etapes.some((e) => e.id === `cols-${noms.utilisateurs}` && e.actions.some((a) => a[2] === "Actif"));
    const sansEchelon = utilisateurs.filter((u) => !u.Echelon);
    if (echelonPrevu && sansEchelon.length) {
      const references = contexte.references || [];
      const nationale = new Set(references.filter((r) => String(r.Academie || "").trim().toLowerCase() === "national").map((r) => r.id));
      ajouter({
        id: "echelons",
        groupe: "Données",
        titre: `Indiquer l'échelon de ${sansEchelon.length} compte${sansEchelon.length > 1 ? "s" : ""}`,
        detail: "Compte rattaché à l'académie « National » : échelon National ; les autres : Académique. Les DSDEN se déclarent ensuite à la main (échelon Départemental et départements).",
        actions: sansEchelon.map((u) => [
          "UpdateRecord",
          noms.utilisateurs,
          u.id,
          { Echelon: nationale.has(u.Academie) ? "National" : "Académique", ...(actifPrevu && u.Actif == null ? { Actif: true } : {}) },
        ]),
      });
    }
    // formulaires par défaut (questions de la v1), si la table Formulaires est vide
    const formulairesPrevus = !!meta[noms.formulaires] || tablesCreees.has("formulaires");
    if (formulairesPrevus && window.FormulairesDefaut && !(contexte.formulaires || []).length) {
      const maintenant = Date.now() / 1000;
      const ligne = (nom, genre, table, questions) => {
        const contenu = JSON.stringify({ questions });
        return ["AddRecord", noms.formulaires, null, { Nom: nom, Genre: genre, Table: table, Brouillon: contenu, Publie: contenu, Publie_le: maintenant, Modifie_le: maintenant }];
      };
      ajouter({
        id: "formulaires-defaut",
        groupe: "Données",
        titre: "Créer les formulaires par défaut (recrutement et enquête)",
        detail: "Questions de la v1, modifiables ensuite dans l'onglet Formulaires sans toucher au code.",
        actions: [
          ligne("Recrutement (par défaut)", "Recrutement", noms.candidats, window.FormulairesDefaut.recrutement),
          ligne("Enquête de satisfaction (par défaut)", "Enquête", noms.enquete, window.FormulairesDefaut.enquete),
        ],
      });
    }
    // colonnes des questions des formulaires publiés (ou par défaut) absentes de la table des réponses : sans elles,
    // les réponses à ces questions seraient ignorées à l'enregistrement
    if (window.FormulairesDefaut) {
      const aVerifier = (contexte.formulaires || []).length
        ? contexte.formulaires.filter((f) => f.Publie).map((f) => ({ table: f.Table, questions: (safeJSON(f.Publie) || {}).questions || [] }))
        : formulairesPrevus
          ? [
              { table: noms.candidats, questions: window.FormulairesDefaut.recrutement },
              { table: noms.enquete, questions: window.FormulairesDefaut.enquete },
            ]
          : [];
      const parTable = {};
      for (const { table, questions } of aVerifier) {
        if (!meta[table]) continue;
        for (const c of colonnesQuestions(questions)) {
          if (meta[table].colonnes[c.col] || (parTable[table] || []).some((x) => x.col === c.col)) continue;
          (parTable[table] = parTable[table] || []).push(c);
        }
      }
      for (const [table, cols] of Object.entries(parTable))
        ajouter({
          id: `questions-${table}`,
          groupe: "Données",
          titre: `Créer ${cols.length} colonne${cols.length > 1 ? "s" : ""} de questions dans ${table}`,
          detail: `${cols.map((c) => c.col).join(", ")}. Questions des formulaires sans colonne dans ce document : leurs réponses seraient ignorées.`,
          actions: cols.map((c) => ["AddColumn", table, c.col, c.info]),
        });
    }
    return { etapes, noms, assoc, tablesCreees: [...tablesCreees] };
  }

  // Colonnes Grist à prévoir pour une liste de questions : [{ col, info }]
  function colonnesQuestions(questions) {
    const sorties = [];
    for (const q of questions || []) {
      const cols = q.type === "EtablissementUAI" ? [q.colonneCibleNom, q.colonneCibleUai] : [q.colonneCible];
      for (const col of cols.filter(Boolean)) {
        if (sorties.some((x) => x.col === col)) continue;
        const type = (window.FormulairesDefaut && window.FormulairesDefaut.TYPES[q.type]) || "Text";
        const info = { type: q.type === "EtablissementUAI" ? "Text" : type, isFormula: false, formula: "" };
        if (info.type === "Choice" && q.optionsChoix) info.widgetOptions = JSON.stringify({ choices: String(q.optionsChoix).split(";").map((x) => x.trim()).filter(Boolean) });
        sorties.push({ col, info });
      }
    }
    return sorties;
  }

  // Options d'affichage actuelles d'une colonne (objet), pour les compléter sans les écraser
  function optionsColonne(meta, table, col) {
    const c = col && meta[table] && meta[table].colonnes[col],
      options = c && safeJSON(c.widgetOptions);
    return options && typeof options === "object" && !Array.isArray(options) ? options : {};
  }

  function safeJSON(texte) {
    if (texte && typeof texte === "object") return texte;
    try {
      return texte ? JSON.parse(texte) : null;
    } catch (_) {
      return null;
    }
  }

  // Exécute les étapes une par une : une étape qui échoue n'empêche pas les suivantes ; renvoie le journal
  async function appliquer(etapes) {
    const resultats = [];
    for (const etape of etapes) {
      try {
        let actions = etape.actions;
        if (etape.configCle) actions = [S.actionConfig(await S.lireConfig(), etape.configCle, etape.configValeur)];
        if (actions.length) await Donnees.ecrire(actions);
        resultats.push({ etape, ok: true });
      } catch (erreur) {
        resultats.push({ etape, ok: false, erreur: (erreur && erreur.message) || String(erreur) });
      }
    }
    return resultats;
  }

  Object.assign(window.Socle, { planInstallation, appliquer, descriptionColonne, REPRISE_PAGES_V1, MARQUE_FORMULE, safeJSON, colonnesQuestions });
})();
