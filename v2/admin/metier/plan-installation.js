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
  function descriptionColonne(definition, contexte) {
    const type = S.typeAttendu(definition, contexte.noms);
    const description = { type, isFormula: false, formula: "" };
    if (definition.formule) {
      description.isFormula = true;
      description.formula = S.formuleDe(definition.formule, contexte);
    } else if (definition.init) {
      description.formula = S.formuleDe(definition.init, contexte);
    }
    if (definition.choix) description.widgetOptions = S.json({ choices: definition.choix });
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
    const ctx = { noms, general: reglages, pages: { ...pages, ...pagesV1 } };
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
            ...colonnes.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx)]),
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
            actions: manquantes.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx)]),
          });
      }
    }

    /* 2. Tables métier : créées seulement dans un document vierge (avec leur page) ; sinon colonnes manquantes */
    const assoc = S.associations(meta, config);
    for (const [famille, t] of Object.entries(S.TABLES)) {
      if (t.technique) continue;
      const nom = noms[famille],
        definitions = S.COLONNES[famille];
      if (!meta[nom]) {
        ajouter({
          id: `table-${nom}`,
          groupe: "Tables du suivi",
          titre: `Créer la table ${nom}`,
          detail: `${t.libelle} — absente du document. À ne créer que pour un document neuf : si la table existe sous un autre nom, indiquez ce nom dans la carte « Noms des tables ».`,
          coche: false,
          actions: [
            ["AddTable", nom, definitions.map((c) => ({ id: c.id, ...descriptionColonne(c, ctx), widgetOptions: undefined }))],
            ...definitions.filter((c) => c.choix).map((c) => ["ModifyColumn", nom, c.id, { widgetOptions: S.json({ choices: c.choix }) }]),
          ],
        });
        continue;
      }
      const aCreer = definitions.filter((c) => c.creer && !assoc[famille][c.id].col);
      if (aCreer.length)
        ajouter({
          id: `cols-${nom}`,
          groupe: "Colonnes du suivi",
          titre: `Ajouter ${aCreer.length} colonne${aCreer.length > 1 ? "s" : ""} à ${nom}`,
          detail: aCreer.map((c) => c.id + (c.libelle ? ` (${c.libelle})` : "")).join(", "),
          actions: aCreer.map((c) => ["AddColumn", nom, c.id, descriptionColonne(c, ctx)]),
        });
      // formules du socle dépassées (lien d'une page créée depuis, durée de validité changée)
      const aJour = definitions.filter((c) => {
        const a = assoc[famille][c.id];
        if (!a.col || !c.formule) return false;
        const colMeta = meta[nom].colonnes[a.col];
        return colMeta.isFormula && colMeta.formula.includes(MARQUE_FORMULE) && colMeta.formula !== S.formuleDe(c.formule, ctx);
      });
      if (aJour.length)
        ajouter({
          id: `formules-${nom}`,
          groupe: "Colonnes du suivi",
          titre: `Mettre à jour ${aJour.length} formule${aJour.length > 1 ? "s" : ""} de ${nom}`,
          detail: aJour.map((c) => c.id).join(", "),
          actions: aJour.map((c) => ["ModifyColumn", nom, assoc[famille][c.id].col, { formula: S.formuleDe(c.formule, ctx) }]),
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
    // premier tableau de bord commun (repris du modèle de PRISME), sur la table des stages ; à compléter dans l'atelier
    if (!valeurs.tableau_de_bord && meta[noms.stages]) {
      const bloc = (id, titre, col) => ({ id, type: "cross", title: titre, measure: { agg: "count" }, rows: { col }, cols: { col: "" }, conds: [], view: "table" });
      const blocs = {
        name: "Tableau de bord FPGC",
        filters: [],
        blocks: [
          bloc("stages-academie", "Stages par académie", "Academie_de_formation"),
          bloc("stages-statut", "Stages par statut", "Statut_du_stage"),
          bloc("stages-niveau", "Stages par niveau", "Niveau_du_stage"),
        ],
      };
      ajouter({
        id: "config-tableau-de-bord",
        groupe: "Réglages",
        titre: "Créer un premier tableau de bord commun",
        detail: "Trois tableaux sur les stages (par académie, statut et niveau), publiés. À compléter dans l'onglet Tableau de bord ; chaque compte n'y voit que son périmètre.",
        configCle: "tableau_de_bord",
        configValeur: { tableaux: [{ id: "principal", nom: "Tableau de bord FPGC", table: noms.stages, brouillon: blocs, publie: blocs, publie_le: new Date().toISOString() }] },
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
