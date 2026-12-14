/* =====================================================================
   Suivi FPGC v2 — socle commun des widgets : le contrat entre le document Grist et les widgets
   ---------------------------------------------------------------------
   Structure reprise de PRISME (commun/socle.js, 2.63.0-alpha.1), contenu propre au suivi de formation.
   Il fixe :
   - les tables du socle (nom par défaut = nom du document v17, modifiable par la clé « general » de Config) ;
   - les colonnes attendues par les widgets, avec leur type et, pour celles que l'installation peut créer, leur
     formule. Le nom canonique d'une colonne est son nom dans le document v17 : un widget écrit Intitule ou
     Date_de_debut_de_session, le socle le traduit vers la colonne réelle (association de la clé « roles » de Config,
     sinon nom canonique) ;
   - les clés des liens (recrutement, enquête, espace stagiaire) et les échelons (national, académique, départemental) ;
   - la lecture et l'écriture de la table Config ;
   - le modèle : lecture d'une table en lignes aux noms canoniques, actions d'écriture traduites, colonnes absentes
     ignorées à l'écriture (plus de « KeyError » quand le document n'a pas encore une colonne) ;
   - la structure lue dans une copie rangée dans Config quand Grist cache les métadonnées (_grist_*) : « schema » pour
     les pages publiques, « schema_personnel » pour les comptes du personnel qui ne sont pas propriétaires.
   Chargé par chaque page, après commun/outils.js et commun/donnees.js, avant commun/metier/.

   Définit (window.Socle) : VERSION, TABLE_CONFIG, TABLE_ADMIN, TABLE_FORMULAIRES, DEFAUTS_GENERAL, DEFAUTS_FORMATION,
     ELIGIBILITES, TABLES, COLONNES, LIENS, ECHELONS, STATUTS_STAGE, STATUTS_CANDIDAT, STATUTS_COUVERTURE, COULEURS_STATUT,
     SEUILS, FONCTIONS_CIBLES, json, normaliser, typeBase, cibleRef, typeAttendu, typeCompatible, formuleDe, formuleLien,
     formuleAuteur, FORMULES_INIT_ANCIENNES, joursApresStage, MARQUE, lireMeta, lireConfig, general, formation,
     actionConfig, ecrireConfig,
     nomsTables, associations, enLignes, ouvrir, FAMILLES_PUBLIQUES, tablesPubliques, metaDepuisSchema,
     metaGristDepuisSchema, copieStructure.
   Utilise : Donnees (lecture et écriture du document).
   ===================================================================== */
(function () {
  "use strict";

  const VERSION = "2.0.0-alpha.2 (13/12/2026)";

  /* ---------- version publiée (repris de PRISME) ----------
     GitHub Pages laisse les navigateurs garder chaque fichier 10 minutes. Au chargement, la page lit version.json sans
     cache ; si une autre version est publiée, elle se recharge une fois avec ?v=<version>. */
  (function verifierVersion() {
    try {
      const script = document.currentScript;
      if (!script || !script.src || !/^https?:$/.test(location.protocol) || !window.fetch) return;
      fetch(new URL("../version.json", script.src).href, { cache: "no-store" })
        .then((reponse) => (reponse.ok ? reponse.json() : null))
        .then((j) => {
          if (!j || !j.version || j.version === VERSION) return;
          const num = String(j.version).split(" ")[0],
            parametres = new URLSearchParams(location.search);
          if (parametres.get("v") === num) return;
          parametres.set("v", num);
          location.replace(`${location.pathname}?${parametres}${location.hash}`);
        })
        .catch(() => {});
    } catch (_) {
      /* pas de vérification */
    }
  })();

  const TABLE_CONFIG = "Config"; // seul nom fixe : c'est là qu'on lit les autres
  const TABLE_ADMIN = "Administration"; // table vide qui porte la page d'administration (propriétaires)
  const TABLE_FORMULAIRES = "Formulaires";

  const json = (objet) => JSON.stringify(objet);
  // texte comparable : sans accents, sans majuscules, espaces simples (repris de PRISME)
  const normaliser = (texte) =>
    String(texte == null ? "" : texte)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  const typeBase = (type) => String(type || "").split(":")[0];
  const cibleRef = (type) => (/^Ref(List)?:/.test(type || "") ? type.slice(type.indexOf(":") + 1) : null);

  const DEFAUTS_GENERAL = {
    tables: {}, // famille → nom réel, quand il diffère du nom par défaut
    joursLienApresStage: 30, // validité des liens d'enquête et des liens personnels après la fin du stage (décision du 30/11)
    lienDecharge: "", // lien du modèle de décharge (ancien réglage dechargeUrl)
    urlDocument: "", // adresse du document (ancien réglage baseUrlDocument) : liens construits par les pages publiques
  };

  // Niveaux de formation (Config › formation) : code à deux chiffres de la référence d'un stage, niveau à avoir suivi
  // avant ; seuil de présence au-delà duquel le statut « Formé » est proposé. Les niveaux eux-mêmes sont les lignes
  // « Niveau du stage » du référentiel ; un niveau absent d'ici n'a ni code (00) ni prérequis.
  const DEFAUTS_FORMATION = {
    niveaux: {
      F1: { code: "10", prerequis: "" },
      F2: { code: "20", prerequis: "F1" },
      F3: { code: "30", prerequis: "F2" },
      ESA: { code: "40", prerequis: "F3" },
      "Recyclage F1": { code: "11", prerequis: "F1" },
      "Recyclage F2": { code: "21", prerequis: "F2" },
    },
    seuilAssiduite: 80,
  };
  // Verdicts de la colonne Eligibilite (calculée par Grist) : acquis, à vérifier, non éligible
  const ELIGIBILITES = { "Sans prérequis": "ok", "Prérequis suivi": "ok", "Déjà formé à ce niveau": "attention", "Inconnu de l'annuaire": "attention", "Prérequis non trouvé": "non-eligible" };
  const COULEURS_ELIGIBILITE = { "Prérequis suivi": "#B8FEC9", "Déjà formé à ce niveau": "#FEECC2", "Inconnu de l'annuaire": "#FEECC2", "Prérequis non trouvé": "#FFE9E6" };

  const STATUTS_STAGE = ["Brouillon", "Clôturé", "Annulé"];
  const STATUTS_CANDIDAT = ["Candidat", "Liste d'attente", "Stagiaire", "Formé", "Non retenu"];
  const ECHELONS = ["National", "Académique", "Départemental"];
  // Repères du pilotage (seuils de la v1 : bon ≥ 90 %, à surveiller ≥ 70 %, critique en dessous)
  const SEUILS = { bon: 90, surveiller: 70 };
  const STATUTS_COUVERTURE = ["Bon", "À surveiller", "Critique"];
  const COULEURS_STATUT = { Bon: "#B8FEC9", "À surveiller": "#FEECC2", Critique: "#FFE9E6" };
  // Cible automatique : un poste par fonction de direction et par établissement (v1, 46e et 56e échanges)
  const FONCTIONS_CIBLES = {
    Ecole: ["Directeur d'école"],
    Collège: ["Principal", "Principal adjoint", "Secrétaire général"],
    Lycée: ["Proviseur", "Proviseur adjoint", "Secrétaire général"],
  };

  /* ---------- Tables du socle ----------
     famille → { nom (par défaut), libelle, creer (l'installation peut la créer dans un document vierge) }. */
  const TABLES = {
    config: { nom: TABLE_CONFIG, libelle: "Réglages (Config)", technique: true },
    administration: { nom: TABLE_ADMIN, libelle: "Page d'administration", technique: true },
    formulaires: { nom: TABLE_FORMULAIRES, libelle: "Formulaires", technique: true },
    reference: { nom: "Reference", libelle: "Référentiel (académies, niveaux)" },
    departements: { nom: "Departements", libelle: "Départements (référentiel, indicateurs)", creerAuto: true },
    utilisateurs: { nom: "Utilisateurs", libelle: "Personnel (comptes Grist)" },
    stages: { nom: "BD_Stages2", libelle: "Stages" },
    candidats: { nom: "Candidats_du_stage", libelle: "Candidatures" },
    intervenants: { nom: "Intervenants_du_stage", libelle: "Formateurs et intervenants" },
    planning: { nom: "Planning_du_stage", libelle: "Planning des stages" },
    emargement: { nom: "Emargement_du_stage", libelle: "Émargement" },
    logistique: { nom: "Administration_et_logistique", libelle: "Logistique et coûts" },
    enquete: { nom: "Enquete_de_satisfaction", libelle: "Enquête de satisfaction" },
    notesModules: { nom: "Satisfaction_modules", libelle: "Notes par module" },
    annuaire: { nom: "Annuaire_FPGC", libelle: "Annuaire des personnels formés" },
    modules: { nom: "Modules_de_formation", libelle: "Bibliothèque de modules" },
    etablissements: { nom: "Etablissements_education_nationale", libelle: "Établissements (annuaire de l'éducation)" },
    objectifs: { nom: "Objectifs_previsionnels", libelle: "Objectifs prévisionnels" },
    ciblesFonction: { nom: "Cibles_fonction_overrides", libelle: "Cibles par fonction" },
  };

  /* ---------- Colonnes attendues ----------
     Une colonne : { id (nom canonique), type, formule (colonne formule), init (formule d'initialisation),
     choix (liste de choix), creer (l'installation propose de la créer si elle manque), libelle }.
     Types : « Ref:@famille » désigne la table réelle de la famille. Seules les colonnes « creer » sont proposées par
     l'installation ; les autres existent dans le document v17 et sont seulement vérifiées. */
  const C = (id, type, options = {}) => ({ id, type, ...options });
  const COLONNES = {
    config: [C("Cle", "Text", { creer: true }), C("Valeur", "Text", { creer: true }), C("Modifie_le", "DateTime:Europe/Paris", { creer: true })],
    administration: [],
    formulaires: [
      C("Nom", "Text", { creer: true }),
      C("Genre", "Choice", { creer: true, choix: ["Recrutement", "Enquête"] }),
      C("Table", "Text", { creer: true }),
      C("Brouillon", "Text", { creer: true }),
      C("Publie", "Text", { creer: true }),
      C("Publie_le", "DateTime:Europe/Paris", { creer: true }),
      C("Modifie_le", "DateTime:Europe/Paris", { creer: true }),
    ],
    reference: [
      C("Academie", "Text"),
      C("Code_academique", "Text"),
      C("Departements", "Any"),
      C("Niveau_du_stage", "Choice"),
      // indicateurs par académie (lignes d'académie seulement)
      C("Cible_formation", "Int", { creer: true, formule: "@ind:aca_Cible_formation", libelle: "Postes à former (cible)" }),
      C("Postes_couverts", "Int", { creer: true, formule: "@ind:aca_Postes_couverts", libelle: "Postes occupés par une personne formée" }),
      C("Taux_de_couverture", "Numeric", { creer: true, formule: "@ind:aca_Taux_de_couverture", libelle: "Taux de couverture (%)" }),
      C("Statut_couverture", "Choice", { creer: true, formule: "@ind:aca_Statut_couverture", libelle: "Repère", choix: STATUTS_COUVERTURE, couleurs: COULEURS_STATUT }),
    ],
    utilisateurs: [
      C("Email", "Text"),
      C("Nom", "Text"),
      C("Academie", "Ref:@reference"),
      C("Echelon", "Choice", { creer: true, choix: ECHELONS, libelle: "Échelon" }),
      C("Departements", "ChoiceList", { creer: true, libelle: "Départements (échelon départemental)" }),
      C("Actif", "Bool", { creer: true, init: "True" }),
    ],
    stages: [
      C("Reference_de_stage", "Text"),
      C("Intitule", "Text", { creer: true, libelle: "Intitulé" }),
      C("Description", "Text", { creer: true }),
      C("Date_de_debut_de_session", "DateTime:Europe/Paris"),
      C("Date_de_fin_de_session", "DateTime:Europe/Paris"),
      C("Academie_de_formation", "Ref:@reference"),
      C("Departement_de_formation", "Text", { creer: true, libelle: "Département de formation (nom, comme dans l’annuaire de l’éducation)" }),
      C("Niveau_du_stage", "Ref:@reference"),
      C("Statut_du_stage", "Choice", { choix: STATUTS_STAGE }),
      C("Effectif_theorique", "Int", { creer: true, libelle: "Effectif théorique" }),
      C("Public_cible", "Choice", { creer: true, choix: ["Cadres intermédiaires", "Directeurs d'école", "Mixte"] }),
      C("Internat", "Bool"),
      C("Stage_modele_source", "Ref:@stages", { creer: true }),
      C("UUID", "Text", { creer: true, init: "UUID()", libelle: "Clé du lien de recrutement" }),
      C("Satisfaction_UUID", "Text", { creer: true, init: "UUID()", libelle: "Clé du lien d'enquête" }),
      C("Formulaire_URL", "Text"), // v1 : lien écrit par le widget (gardé jusqu'à la bascule)
      C("Satisfaction_URL", "Text"), // v1
      C("Formulaire_recrutement", "Ref:@formulaires", { creer: true }),
      C("Formulaire_enquete", "Ref:@formulaires", { creer: true, libelle: "Formulaire d'enquête" }),
      C("Config_recrutement", "Text", { creer: true, libelle: "Configuration du recrutement (JSON)" }),
      C("Config_enquete", "Text", { creer: true, libelle: "Configuration de l'enquête (JSON)" }),
      C("Sous_groupes", "Text", { creer: true, libelle: "Sous-groupes (JSON)" }),
      C("Recrutement_jusqu_au", "Date", { creer: true, libelle: "Recrutement ouvert jusqu'au" }),
      C("Enquete_jusqu_au", "Date", { creer: true, libelle: "Enquête ouverte jusqu'au" }),
      C("Recrutement_valide", "Bool", { creer: true, formule: "@formuleRecrutementValide" }),
      C("Enquete_valide", "Bool", { creer: true, formule: "@formuleEnqueteValide" }),
      C("Lien_recrutement", "Text", { creer: true, formule: "@lien:recrutement" }),
      C("Lien_enquete", "Text", { creer: true, formule: "@lien:enquete" }),
      // indicateurs par stage (tableau de bord)
      C("Annee_scolaire", "Text", { creer: true, formule: "@ind:Annee_scolaire", libelle: "Année scolaire" }),
      C("Stagiaires_formes", "Int", { creer: true, formule: "@ind:Stagiaires_formes", libelle: "Stagiaires formés" }),
      C("Reponses_enquete", "Int", { creer: true, formule: "@ind:Reponses_enquete", libelle: "Réponses à l'enquête" }),
      C("Taux_de_reponse", "Numeric", { creer: true, formule: "@ind:Taux_de_reponse", libelle: "Taux de réponse à l'enquête (%)" }),
    ],
    candidats: [
      C("Stage", "Ref:@stages"),
      C("Nom", "Text"),
      C("Prenom", "Text"),
      C("Mel", "Text"),
      C("Statut", "Choice", { choix: STATUTS_CANDIDAT }),
      C("Sous_groupe", "Text", { creer: true }),
      C("Fonction", "Text"),
      C("Academie_d_affectation", "Text"),
      C("UAI_etablissement_d_affectation", "Text"),
      C("Nom_etablissement_d_affectation", "Text"),
      C("UUID_personnel", "Text", { creer: true, libelle: "Clé du lien personnel" }),
      C("Lien_personnel", "Text"), // v1
      C("Lien_expire_le", "Date", { creer: true, libelle: "Lien personnel valable jusqu'au (si prolongé)" }),
      C("Lien_valide", "Bool", { creer: true, formule: "@formuleLienPersonnelValide" }),
      C("Lien_espace", "Text", { creer: true, formule: "@lien:stagiaire", libelle: "Lien de l'espace stagiaire" }),
      C("Auteur", "Text", { creer: true, init: "@formuleAuteur" }),
      C("Cree_le", "DateTime:Europe/Paris", { creer: true, init: "NOW()", libelle: "Créé le" }),
      C("Annee_scolaire", "Text", { creer: true, formule: "@ind:cand_Annee_scolaire", libelle: "Année scolaire du stage" }),
      C("Eligibilite", "Choice", { creer: true, formule: "@formuleEligibilite", libelle: "Éligibilité au niveau du stage", choix: Object.keys(ELIGIBILITES), couleurs: COULEURS_ELIGIBILITE }),
    ],
    intervenants: [
      C("Stage", "Ref:@stages"),
      C("Nom", "Text"),
      C("Contact", "Text"),
      C("Role_specialite", "Text"),
      C("Organisme", "Text"),
      C("Type", "Choice", { choix: ["Formateur", "Intervenant"] }),
      C("Sous_groupe", "Text"),
      C("Confirme", "Bool"),
      C("Couleur", "Text", { creer: true }),
    ],
    planning: [
      C("Stage", "Ref:@stages"),
      C("Jour", "Date"),
      C("Heure_de_debut", "Text"),
      C("Duree", "Numeric"),
      C("Titre", "Text"),
      C("Modalite", "Text"),
      C("Intervenant", "Ref:@intervenants"),
      C("Sous_groupe", "Text", { creer: true }),
    ],
    emargement: [
      C("Stage", "Ref:@stages"),
      C("Candidat", "Ref:@candidats"),
      C("Jour", "Date"),
      C("Demi_journee", "Choice"),
      C("Present", "Bool"),
      C("Auteur", "Text", { creer: true, init: "@formuleAuteur" }),
    ],
    logistique: [
      C("Reference_de_stage", "Ref:@stages"),
      C("Lieu", "Text"),
      C("Nombre_de_personnes_hebergees", "Numeric"),
      C("Nombre_de_personnes_restaurees", "Numeric"),
      C("Cout_hebergement", "Numeric"),
      C("Cout_restauration", "Numeric"),
      C("Cout_transport", "Numeric"),
      C("Cout_total", "Numeric"),
    ],
    enquete: [C("Stage", "Ref:@stages"), C("Date_de_reponse", "DateTime:Europe/Paris"), C("Note_globale", "Numeric")],
    notesModules: [C("Enquete", "Ref:@enquete"), C("Titre_module", "Text"), C("Reponse", "Any")],
    annuaire: [
      C("Fonction", "Text"),
      C("Nom", "Text"),
      C("Prenom", "Text"),
      C("Mel", "Text"),
      C("Academie_d_affectation", "Ref:@reference"),
      C("References_de_stage", "Text"),
      C("UAI_etablissement_d_affectation", "Text"),
    ],
    modules: [C("Titre", "Text"), C("Niveau", "Any"), C("Type", "Choice"), C("Ordre", "Int")],
    // colonnes de la copie locale de l'annuaire de l'éducation (noms de la v1, widget de pilotage)
    etablissements: [
      C("UAI", "Text"),
      C("Nom_etablissement", "Text"),
      C("Type_etablissement", "Text"),
      C("Libelle_nature", "Text", { creer: true, libelle: "Libellé de nature" }),
      C("Code_departement", "Text"),
      C("Libelle_departement", "Text"),
      C("Code_academie", "Text"),
      C("Libelle_academie", "Ref:@reference"),
      C("Statut_public_prive", "Text"),
      C("Latitude", "Numeric"),
      C("Longitude", "Numeric"),
      C("Actif", "Bool"),
      // indicateurs de pilotage (repris de la « cible auto » de la v1, calculés par Grist)
      C("Cible_formation", "Int", { creer: true, formule: "@ind:Cible_formation", libelle: "Postes à former (cible)" }),
      C("Postes_couverts", "Int", { creer: true, formule: "@ind:Postes_couverts", libelle: "Postes occupés par une personne formée" }),
      C("Personnels_formes", "Int", { creer: true, formule: "@ind:Personnels_formes", libelle: "Personnels formés affectés" }),
      C("Taux_de_couverture", "Numeric", { creer: true, formule: "@ind:Taux_de_couverture", libelle: "Taux de couverture (%)" }),
      C("Au_moins_un_forme", "Bool", { creer: true, formule: "@ind:Au_moins_un_forme", libelle: "Au moins une personne formée" }),
    ],
    objectifs: [
      C("Academie", "Ref:@reference"),
      C("Annee", "Text"),
      C("Stages_prevus", "Int"),
      C("Personnels_a_former_prevus", "Int"),
      C("Stages_realises", "Int", { creer: true, formule: "@ind:Stages_realises", libelle: "Stages clôturés" }),
      C("Personnels_formes", "Int", { creer: true, formule: "@ind:Personnels_formes", libelle: "Personnels formés" }),
      C("Taux_stages", "Numeric", { creer: true, formule: "@ind:Taux_stages", libelle: "Réalisation des stages (%)" }),
      C("Taux_personnels", "Numeric", { creer: true, formule: "@ind:Taux_personnels", libelle: "Réalisation des personnels à former (%)" }),
      C("Statut_stages", "Choice", { creer: true, formule: "@ind:Statut_stages", libelle: "Repère stages", choix: STATUTS_COUVERTURE, couleurs: COULEURS_STATUT }),
      C("Statut_personnels", "Choice", { creer: true, formule: "@ind:Statut_personnels", libelle: "Repère personnels", choix: STATUTS_COUVERTURE, couleurs: COULEURS_STATUT }),
    ],
    ciblesFonction: [C("Academie", "Ref:@reference"), C("UAI_etablissement", "Text"), C("Fonction", "Text"), C("Cible", "Int")],
    // référentiel des départements (créé par l'installation à partir du fond de carte) : DSDEN, indicateurs par département
    departements: [
      C("Code", "Text", { creer: true }),
      C("Nom", "Text", { creer: true }),
      C("Academie", "Ref:@reference", { creer: true, libelle: "Académie" }),
      C("Etablissements_cibles", "Int", { creer: true, formule: "@ind:Etablissements_cibles", libelle: "Établissements concernés" }),
      C("Cible_formation", "Int", { creer: true, formule: "@ind:Cible_formation", libelle: "Postes à former (cible)" }),
      C("Postes_couverts", "Int", { creer: true, formule: "@ind:Postes_couverts", libelle: "Postes occupés par une personne formée" }),
      C("Personnels_formes", "Int", { creer: true, formule: "@ind:Personnels_formes", libelle: "Personnels formés affectés" }),
      C("Etablissements_avec_forme", "Int", { creer: true, formule: "@ind:Etablissements_avec_forme", libelle: "Établissements avec au moins une personne formée" }),
      C("Taux_de_couverture", "Numeric", { creer: true, formule: "@ind:Taux_de_couverture", libelle: "Taux de couverture (%)" }),
      C("Statut_couverture", "Choice", { creer: true, formule: "@ind:Statut_couverture", libelle: "Repère", choix: STATUTS_COUVERTURE, couleurs: COULEURS_STATUT }),
    ],
  };

  /* ---------- Liens ----------
     Clé de lien Grist : paramètre d'URL « <param>_=<clé> » (user.LinkKey.<param> dans les règles d'accès).
     Les noms des paramètres sont ceux de la v1 (règles en place, liens déjà diffusés). */
  const LIENS = {
    recrutement: { famille: "stages", param: "UUID", cle: "UUID", valide: "Recrutement_valide", page: "recrutement" },
    enquete: { famille: "stages", param: "SatisfactionUUID", cle: "Satisfaction_UUID", valide: "Enquete_valide", page: "enquete" },
    stagiaire: { famille: "candidats", param: "CandidatUUID", cle: "UUID_personnel", valide: "Lien_valide", page: "stagiaire" },
  };

  /* ---------- Formules ---------- */
  // Marque des formules posées par le socle : l'installation ne met à jour que les formules qui la portent.
  const MARQUE = "Socle FPGC v2";
  // Auteur d'une ligne (formule d'initialisation) : adresse du compte Grist, sinon la nature du lien utilisé.
  // user.LinkKey ne porte que les clés présentes dans l'adresse : lire une clé absente (lk.UUID) lève AttributeError
  // dans une formule (les règles d'accès, elles, la voient vide). D'où getattr(…, None).
  // La colonne garde la valeur envoyée par le widget s'il en envoie une : elle informe, elle ne prouve rien.
  const formuleAuteur = () =>
    [
      `# Auteur de la ligne : compte Grist, sinon nature du lien. ${MARQUE}.`,
      "if user.IsLoggedIn and user.Email and user.Email != 'anon@getgrist.com':",
      "  return user.Email",
      "lk = user.LinkKey",
      `if getattr(lk, "${LIENS.stagiaire.param}", None):`,
      "  return 'Stagiaire (lien personnel)'",
      `if getattr(lk, "${LIENS.recrutement.param}", None):`,
      "  return 'Candidat (lien de recrutement)'",
      `if getattr(lk, "${LIENS.enquete.param}", None):`,
      "  return 'Enquête (lien)'",
      "return 'Inconnu'",
    ].join("\n");
  // Formules d'initialisation des versions précédentes du socle, remplacées par l'installation (sans marque, la
  // première version ne se reconnaît qu'à son texte exact).
  const FORMULES_INIT_ANCIENNES = {
    formuleAuteur: [
      [
        "if user.IsLoggedIn and user.Email and user.Email != 'anon@getgrist.com':",
        "  return user.Email",
        "lk = user.LinkKey",
        `if lk.${LIENS.stagiaire.param}:`,
        "  return 'Stagiaire (lien personnel)'",
        `if lk.${LIENS.recrutement.param}:`,
        "  return 'Candidat (lien de recrutement)'",
        `if lk.${LIENS.enquete.param}:`,
        "  return 'Enquête (lien)'",
        "return 'Inconnu'",
      ].join("\n"),
    ],
  };

  // Validité des liens (décision du 30/11) : recrutement jusqu'à la date choisie (à défaut, jusqu'au début du stage) ;
  // enquête et lien personnel jusqu'à la fin du stage + N jours (N = joursLienApresStage), sauf prolongation.
  // Le lien personnel ne vaut qu'une fois la candidature retenue (Stagiaire ou Formé), et plus pour un stage annulé :
  // avant, la clé ne montre au candidat que sa propre candidature (règles d'accès), pas le stage ni ses camarades.
  // Grist recalcule NOW() environ toutes les heures.
  // Les colonnes DateTime:Europe/Paris rendent des dates à l'heure de Paris : .date() donne le jour calendaire ; une
  // colonne de type Date (acceptée à la place, et inversement) rend déjà un jour. Toute date d'une formule passe par
  // jourParis : comparer un jour à une date et heure lève une erreur en Python.
  const jourParis = (expr) => `(${expr}.date() if hasattr(${expr}, "date") else ${expr})`;
  const enTete = 'aujourdhui = NOW(tz="Europe/Paris").date()';
  // Nombre de jours après la fin du stage : 0 est un choix (lien coupé le dernier jour) ; vide ou illisible : 30.
  function joursApresStage(reglages) {
    const brut = reglages && reglages.joursLienApresStage,
      n = brut === "" || brut == null ? NaN : Number(brut);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : DEFAUTS_GENERAL.joursLienApresStage;
  }
  const STATUTS_LIEN_PERSONNEL = ["Stagiaire", "Formé"];
  const FORMULES = {
    formuleRecrutementValide: () =>
      [
        "# Lien de recrutement utilisable (lu par les règles d'accès). Socle FPGC v2.",
        enTete,
        `fin = ${jourParis("$Recrutement_jusqu_au")}`,
        "if not fin and $Date_de_debut_de_session:",
        `  fin = ${jourParis("$Date_de_debut_de_session")}`,
        "return bool($UUID) and $Statut_du_stage not in ('Clôturé', 'Annulé') and (not fin or aujourdhui <= fin)",
      ].join("\n"),
    formuleEnqueteValide: (general) =>
      [
        "# Lien d'enquête utilisable (lu par les règles d'accès). Socle FPGC v2.",
        enTete,
        `fin = ${jourParis("$Enquete_jusqu_au")}`,
        "if not fin and $Date_de_fin_de_session:",
        `  fin = DATEADD(${jourParis("$Date_de_fin_de_session")}, days=${joursApresStage(general)})`,
        "return bool($Satisfaction_UUID) and $Statut_du_stage != 'Annulé' and (not fin or aujourdhui <= fin)",
      ].join("\n"),
    formuleLienPersonnelValide: (general) =>
      [
        "# Lien personnel du stagiaire utilisable (lu par les règles d'accès) : candidature retenue, lien non expiré. Socle FPGC v2.",
        enTete,
        `if not $UUID_personnel or $Statut not in (${STATUTS_LIEN_PERSONNEL.map((x) => `"${x}"`).join(", ")}):`,
        "  return False",
        "if $Stage and $Stage.Statut_du_stage == 'Annulé':",
        "  return False",
        `fin = ${jourParis("$Lien_expire_le")}`,
        "if not fin and $Stage and $Stage.Date_de_fin_de_session:",
        `  fin = DATEADD(${jourParis("$Stage.Date_de_fin_de_session")}, days=${joursApresStage(general)})`,
        "return not fin or aujourdhui <= fin",
      ].join("\n"),
    // Éligibilité : historique de la personne dans tout le document (annuaire, candidatures « Formé »), quelle que soit
    // l'académie. Les règles d'accès ne laissent au personnel que l'annuaire de son académie ; la formule, calculée par
    // Grist, voit tout et ne livre que son verdict. Codes et prérequis écrits dans la formule depuis Config › formation :
    // l'onglet Configuration la met à jour quand ils changent.
    formuleEligibilite: (general, contexte) => {
      const n = contexte.noms || nomsTables(general),
        niveaux = (contexte.formation || formation(null)).niveaux;
      const prerequis = Object.fromEntries(Object.entries(niveaux).filter(([, v]) => v.prerequis).map(([k, v]) => [k, v.prerequis]));
      const codes = Object.fromEntries(Object.entries(niveaux).filter(([, v]) => v.code).map(([k, v]) => [v.code, k]));
      return [
        `# Éligibilité au niveau du stage, sur l'historique de la personne dans tout le document. ${MARQUE}.`,
        `PREREQUIS = ${JSON.stringify(prerequis)}`,
        `CODES = ${JSON.stringify(codes)}`,
        "def niveau_de(stage):",
        "  n = stage.Niveau_du_stage if stage else None",
        '  return n.Niveau_du_stage if hasattr(n, "Niveau_du_stage") else (n or "")',
        "niveau = niveau_de($Stage)",
        "if not niveau:",
        "  return None",
        "mel = ($Mel or '').strip()",
        "def de_la_personne(table, **filtres):",
        "  trouves = {}",
        "  for m in set([mel, mel.lower()]) if mel else []:",
        "    for r in table.lookupRecords(Mel=m, **filtres):",
        "      trouves[r.id] = r",
        "  if not mel and $Nom and $Prenom:",
        "    for r in table.lookupRecords(Nom=$Nom, Prenom=$Prenom, **filtres):",
        "      trouves[r.id] = r",
        "  return list(trouves.values())",
        `fiches = de_la_personne(${n.annuaire})`,
        `formes = [c for c in de_la_personne(${n.candidats}, Statut="Formé") if c.id != $id]`,
        "suivis = set(niveau_de(c.Stage) for c in formes)",
        "for f in fiches:",
        "  for ref in (f.References_de_stage or '').split(','):",
        "    ref = ref.strip()",
        "    if len(ref) == 10 and ref[6:8] in CODES:",
        "      suivis.add(CODES[ref[6:8]])",
        "if niveau in suivis:",
        '  return "Déjà formé à ce niveau"',
        "if niveau not in PREREQUIS:",
        '  return "Sans prérequis"',
        "if PREREQUIS[niveau] in suivis:",
        '  return "Prérequis suivi"',
        `return "Prérequis non trouvé" if (fiches or formes) else "Inconnu de l'annuaire"`,
      ].join("\n");
    },
    formuleAuteur,
  };
  /* Indicateurs de pilotage (reprise du widget de pilotage de la v1) : calculés par Grist dans le document, ils sont
     les mêmes pour tous les écrans (tableau de bord, vues Grist, exports), suivent les règles d'accès (chacun ne voit
     que les lignes de son périmètre) et servent aussi à l'échelon national. Noms de tables réels passés par noms. */
  const pyFonctions = () => `FONCTIONS = ${JSON.stringify(FONCTIONS_CIBLES)}`;
  const pyStatut = (expr) =>
    [`t = ${expr}`, "if t is None:", "  return None", `return "Bon" if t >= ${SEUILS.bon} else ("À surveiller" if t >= ${SEUILS.surveiller} else "Critique")`].join("\n");
  const pyTaux = (num, den) => `return round(100.0 * ${num} / ${den}, 1) if ${den} else None`;
  // prélude commun aux postes d'un établissement : fonctions ciblées et ajustements de cible
  function pyPostes(noms) {
    const ajust = noms.ciblesFonction
      ? [
          "ajust = {}",
          `for o in ${noms.ciblesFonction}.lookupRecords(UAI_etablissement=$UAI):`,
          '  f = "Secrétaire général" if o.Fonction == "Adjoint gestionnaire" else o.Fonction',
          "  ajust[f] = int(o.Cible or 0)",
        ]
      : ["ajust = {}"];
    return [pyFonctions(), 'if not $UAI or getattr(rec, "Actif", True) is False:', "  return 0", "fonctions = FONCTIONS.get($Type_etablissement, [])", ...ajust];
  }
  const INDICATEURS = {
    // établissement
    Cible_formation: (n) => [`# Postes à former : un par fonction de direction, ajustable dans ${n.ciblesFonction || "(pas de table d'ajustements)"}. ${MARQUE}.`, ...pyPostes(n), "return sum(ajust.get(f, 1) for f in fonctions)"],
    Postes_couverts: (n) => [
      `# Postes ciblés occupés par une personne formée (au plus la cible de chaque fonction). ${MARQUE}.`,
      ...pyPostes(n),
      "formes = {}",
      `for p in ${n.annuaire}.lookupRecords(UAI_etablissement_d_affectation=$UAI):`,
      '  f = "Secrétaire général" if p.Fonction == "Adjoint gestionnaire" else (p.Fonction or "")',
      "  formes[f] = formes.get(f, 0) + 1",
      "return sum(min(formes.get(f, 0), ajust.get(f, 1)) for f in fonctions)",
    ],
    Personnels_formes: (n, famille) =>
      famille === "objectifs"
        ? [`# Personnels formés dans les stages de l'académie pour l'année scolaire. ${MARQUE}.`, `return SUM(s.Stagiaires_formes for s in ${n.stages}.lookupRecords(Academie_de_formation=$Academie, Annee_scolaire=$Annee))`]
        : famille === "departements"
          ? [`# ${MARQUE}.`, `return SUM(${n.etablissements}.lookupRecords(Code_departement=$Code).Personnels_formes)`]
          : [`# Personnels formés (annuaire) affectés dans l'établissement. ${MARQUE}.`, `return len(${n.annuaire}.lookupRecords(UAI_etablissement_d_affectation=$UAI)) if $UAI else 0`],
    Taux_de_couverture: () => [`# ${MARQUE}.`, pyTaux("$Postes_couverts", "$Cible_formation")],
    Au_moins_un_forme: () => [`# ${MARQUE}.`, "return bool($Personnels_formes)"],
    // département (référentiel Departements, rapproché des établissements par le code du département, sur 3 caractères comme dans l'annuaire : 069, 02A, 974)
    Etablissements_cibles: (n) => [`# ${MARQUE}.`, `return len([e for e in ${n.etablissements}.lookupRecords(Code_departement=$Code) if e.Cible_formation])`],
    Etablissements_avec_forme: (n) => [`# ${MARQUE}.`, `return len([e for e in ${n.etablissements}.lookupRecords(Code_departement=$Code) if e.Personnels_formes])`],
    Statut_couverture: () => [`# Repère : bon ≥ ${SEUILS.bon} %, à surveiller ≥ ${SEUILS.surveiller} %. ${MARQUE}.`, pyStatut("$Taux_de_couverture")],
    // académie (lignes d'académie du référentiel)
    aca_Cible_formation: (n) => [`# ${MARQUE}.`, "if not $Academie:", "  return None", `return SUM(${n.etablissements}.lookupRecords(Libelle_academie=$id).Cible_formation)`],
    aca_Postes_couverts: (n) => [`# ${MARQUE}.`, "if not $Academie:", "  return None", `return SUM(${n.etablissements}.lookupRecords(Libelle_academie=$id).Postes_couverts)`],
    aca_Taux_de_couverture: () => [`# ${MARQUE}.`, pyTaux("$Postes_couverts", "$Cible_formation")],
    aca_Statut_couverture: () => [`# Repère : bon ≥ ${SEUILS.bon} %, à surveiller ≥ ${SEUILS.surveiller} %. ${MARQUE}.`, pyStatut("$Taux_de_couverture")],
    // stage
    Annee_scolaire: () => [
      `# Année scolaire du début du stage (août à juillet), heure de Paris. ${MARQUE}.`,
      "if not $Date_de_debut_de_session:",
      "  return None",
      `d = ${jourParis("$Date_de_debut_de_session")}`,
      'return "%d-%d" % ((d.year, d.year + 1) if d.month >= 8 else (d.year - 1, d.year))',
    ],
    Stagiaires_formes: (n) => [`# ${MARQUE}.`, `return len(${n.candidats}.lookupRecords(Stage=$id, Statut="Formé"))`],
    Reponses_enquete: (n) => [`# ${MARQUE}.`, `return len(${n.enquete}.lookupRecords(Stage=$id))`],
    Taux_de_reponse: () => [`# ${MARQUE}.`, pyTaux("$Reponses_enquete", "$Stagiaires_formes")],
    cand_Annee_scolaire: () => [`# ${MARQUE}.`, "return $Stage.Annee_scolaire if $Stage else None"],
    // objectifs prévisionnels
    Stages_realises: (n) => [`# Stages clôturés de l'académie pour l'année scolaire. ${MARQUE}.`, `return len(${n.stages}.lookupRecords(Academie_de_formation=$Academie, Annee_scolaire=$Annee, Statut_du_stage="Clôturé"))`],
    Taux_stages: () => [`# ${MARQUE}.`, pyTaux("$Stages_realises", "$Stages_prevus")],
    Taux_personnels: () => [`# ${MARQUE}.`, pyTaux("$Personnels_formes", "$Personnels_a_former_prevus")],
    Statut_stages: () => [`# ${MARQUE}.`, pyStatut("$Taux_stages")],
    Statut_personnels: () => [`# ${MARQUE}.`, pyStatut("$Taux_personnels")],
  };
  // indicateurs des départements : mêmes sommes que les académies, par nom de département
  for (const c of ["Cible_formation", "Postes_couverts"])
    INDICATEURS[`dep_${c}`] = (n) => [`# ${MARQUE}.`, `return SUM(${n.etablissements}.lookupRecords(Code_departement=$Code).${c})`];

  // Lien d'une page avec sa clé : SELF_HYPERLINK, calculé par Grist (plus de « baseUrlDocument » à saisir).
  // page : numéro de la page dans le document (clé « pages » de Config) ; sans page connue, la colonne reste vide.
  function formuleLien(nature, pages) {
    const lien = LIENS[nature],
      page = pages && pages[lien.page];
    if (!page) return `# Lien ${nature}. Socle FPGC v2. Page « ${lien.page} » pas encore créée (onglet Pages de l'administration).\nreturn None`;
    return `# Lien ${nature}. Socle FPGC v2.\nif not $${lien.cle}:\n  return None\nreturn SELF_HYPERLINK(page=${Number(page)}, LinkKey_${lien.param}=$${lien.cle})`;
  }
  // Formule effective d'une colonne attendue (ou chaîne vide), noms canoniques remplacés par les colonnes réelles
  function formuleDe(texte, contexte, famille) {
    if (!texte) return "";
    if (texte.startsWith("@lien:")) return formuleLien(texte.slice(6), contexte.pages);
    if (texte.startsWith("@ind:")) {
      let cle = texte.slice(5);
      // même nom de colonne, calcul propre à la table : départements
      if (famille === "departements" && INDICATEURS[`dep_${cle}`]) cle = `dep_${cle}`;
      return INDICATEURS[cle](contexte.noms || nomsTables(contexte.general || DEFAUTS_GENERAL), famille).join("\n");
    }
    if (texte.startsWith("@")) return FORMULES[texte.slice(1)](contexte.general || DEFAUTS_GENERAL, contexte);
    return texte;
  }

  /* ---------- Lecture des métadonnées Grist (repris de PRISME) ---------- */
  async function lireMeta() {
    const [tablesGrist, colonnesGrist] = await Promise.all([
      Donnees.lire("_grist_Tables"),
      Donnees.lire("_grist_Tables_column"),
    ]);
    const tableParId = {},
      tables = {};
    tablesGrist.id.forEach((idTable, i) => {
      const tableId = tablesGrist.tableId[i];
      if (!tableId || tableId.startsWith("GristHidden")) return;
      tableParId[idTable] = tableId;
      tables[tableId] = { ref: idTable, tableId, colonnes: {} };
    });
    colonnesGrist.id.forEach((idColonne, i) => {
      const tableId = tableParId[colonnesGrist.parentId[i]],
        colId = colonnesGrist.colId[i];
      if (!tableId || !colId || colId === "manualSort" || colId.startsWith("gristHelper")) return;
      tables[tableId].colonnes[colId] = {
        ref: idColonne,
        colId,
        type: colonnesGrist.type[i],
        label: (colonnesGrist.label && colonnesGrist.label[i]) || colId,
        isFormula: !!colonnesGrist.isFormula[i],
        formula: colonnesGrist.formula[i] || "",
        widgetOptions: (colonnesGrist.widgetOptions && colonnesGrist.widgetOptions[i]) || "",
      };
    });
    return tables;
  }

  /* ---------- Config (repris de PRISME) ---------- */
  // null si la table Config n'existe pas ; sinon { valeurs: {clé: objet}, ids: {clé: id de ligne}, erreurs: [] }
  async function lireConfig(meta) {
    if (meta && !meta[TABLE_CONFIG]) return null;
    const table = await Donnees.lireSiPresente(TABLE_CONFIG);
    if (!table) return null;
    const config = { valeurs: {}, ids: {}, erreurs: [] };
    (table.id || []).forEach((id, i) => {
      const cle = String((table.Cle || [])[i] || "").trim();
      if (!cle) return;
      const brut = (table.Valeur || [])[i];
      config.ids[cle] = id;
      try {
        config.valeurs[cle] = brut ? JSON.parse(brut) : null;
      } catch (erreur) {
        config.erreurs.push(`La valeur de la clé « ${cle} » n'est pas un JSON valide : ${erreur.message}`);
      }
    });
    return config;
  }
  function general(config) {
    return { ...DEFAUTS_GENERAL, ...((config && config.valeurs && config.valeurs.general) || {}) };
  }
  // niveaux de formation : réglages du document, niveau par niveau, sur les valeurs par défaut
  function formation(config) {
    const valeur = (config && config.valeurs && config.valeurs.formation) || {};
    return { ...DEFAUTS_FORMATION, ...valeur, niveaux: { ...DEFAUTS_FORMATION.niveaux, ...(valeur.niveaux || {}) } };
  }
  const maintenant = () => Date.now() / 1000;
  function actionConfig(config, cle, valeur) {
    const fields = { Valeur: JSON.stringify(valeur, null, 2), Modifie_le: maintenant() };
    const id = config && config.ids[cle];
    return id ? ["UpdateRecord", TABLE_CONFIG, id, fields] : ["AddRecord", TABLE_CONFIG, null, { Cle: cle, ...fields }];
  }
  async function ecrireConfig(cle, valeur) {
    const config = await lireConfig();
    if (!config) throw new Error("La table Config n'existe pas : lancez d'abord l'installation (page d'administration).");
    await Donnees.ecrire([actionConfig(config, cle, valeur)]);
  }

  /* ---------- Noms réels des tables et des colonnes ---------- */
  function nomsTables(reglagesGeneraux) {
    const noms = {};
    for (const [famille, t] of Object.entries(TABLES))
      noms[famille] = (!t.technique && reglagesGeneraux.tables && reglagesGeneraux.tables[famille]) || t.nom;
    return noms;
  }
  // Type attendu d'une colonne, références résolues vers les tables réelles
  const typeAttendu = (definition, noms) => definition.type.replace(/@(\w+)/, (_, f) => noms[f] || f);
  // Types compatibles : même type de base (Ref:X = Ref:X ; Numeric accepte Int ; Any accepte tout)
  function typeCompatible(reel, attendu) {
    if (!reel || attendu === "Any") return true;
    const a = typeBase(attendu),
      r = typeBase(reel);
    if (a === "Ref" || a === "RefList") return reel === attendu;
    if (a === "Numeric") return r === "Numeric" || r === "Int";
    if (a === "DateTime" || a === "Date") return r === "DateTime" || r === "Date";
    if (a === "Choice" || a === "Text") return r === "Choice" || r === "Text";
    return a === r || r === "Any";
  }
  /* Pour chaque famille, colonne réelle associée à chaque colonne attendue :
     { famille: { canonique: { col, ecart? } } } ; col null si la colonne manque.
     Ordre : association de la clé « roles » de Config, puis nom canonique. Un type différent est signalé (ecart),
     la colonne reste associée : c'est à l'administrateur de la convertir dans Grist. */
  function associations(meta, config) {
    const reglages = general(config),
      noms = nomsTables(reglages),
      roles = (config && config.valeurs && config.valeurs.roles) || {},
      resultat = {};
    for (const [famille, definitions] of Object.entries(COLONNES)) {
      const tableMeta = meta[noms[famille]],
        assoc = (resultat[famille] = {});
      for (const definition of definitions) {
        const choisie = roles[famille] && roles[famille][definition.id];
        const colId = tableMeta && [choisie, definition.id].find((c) => c && tableMeta.colonnes[c]);
        if (!colId) {
          assoc[definition.id] = { col: null };
          continue;
        }
        const attendu = typeAttendu(definition, noms),
          reel = tableMeta.colonnes[colId].type;
        assoc[definition.id] = typeCompatible(reel, attendu) ? { col: colId } : { col: colId, ecart: `${reel} au lieu de ${attendu}` };
      }
    }
    return resultat;
  }

  // Table en colonnes (format fetchTable) → tableau de lignes { id, colonne: valeur }
  function enLignes(table) {
    if (!table || !table.id) return [];
    const cols = Object.keys(table).filter((c) => c !== "id");
    return table.id.map((id, i) => {
      const ligne = { id };
      for (const c of cols) ligne[c] = table[c][i];
      return ligne;
    });
  }

  /* ---------- Modèle ----------
     const m = await Socle.ouvrir();
       m.meta, m.config, m.general, m.noms (famille → table réelle), m.assoc
       m.table(famille)               nom réel de la table (ou null si absente du document)
       m.col(famille, canonique)      nom réel de la colonne (ou null)
       m.a(famille, canonique)        la colonne existe
       await m.lire(famille)          lignes aux noms canoniques ({ id, Intitule, … } ; les autres colonnes gardent leur nom)
       await m.lireSiPresente(famille) même chose, ou [] si la table n'existe pas ou n'est pas lisible
       m.ajouter(famille, champs)     action AddRecord (noms canoniques traduits, colonnes absentes ou formules ignorées)
       m.modifier(famille, id, champs) action UpdateRecord (idem)
       m.supprimer(famille, id)       action RemoveRecord
       await m.ecrire(actions)        Donnees.ecrire ; renvoie les valeurs de retour (identifiants créés)
       m.ignorees                     colonnes ignorées à l'écriture (diagnostic) */
  // Seuls les propriétaires lisent les métadonnées _grist_* de Grist : la règle par défaut du document ferme tout aux
  // autres, et Grist l'applique aussi aux tables _grist_*. Deux copies de la structure sont donc rangées dans Config
  // (commun/metier/schema-public.js) :
  // - « schema » : tables lues par les pages publiques, lisible par les visiteurs munis d'une clé de lien ;
  // - « schema_personnel » : toutes les tables sauf la page d'administration, lisible par le personnel seulement.
  const FAMILLES_PUBLIQUES = ["config", "formulaires", "reference", "stages", "candidats", "intervenants", "planning", "emargement", "enquete", "notesModules", "modules"];
  const tablesPubliques = (noms) => FAMILLES_PUBLIQUES.map((f) => noms[f]).filter(Boolean);
  // Métadonnées reconstituées à partir d'une copie de la structure (Config › schema_personnel ou schema)
  function metaDepuisSchema(schema) {
    const meta = {};
    for (const [tableId, colonnes] of Object.entries((schema && schema.tables) || {})) {
      meta[tableId] = { ref: null, tableId, colonnes: {} };
      for (const c of colonnes) meta[tableId].colonnes[c.colId] = { ref: null, colId: c.colId, type: c.type, label: c.label || c.colId, isFormula: !!c.isFormula, formula: c.formula || "", widgetOptions: c.widgetOptions || "" };
    }
    return meta;
  }
  // Même copie au format des tables _grist_Tables et _grist_Tables_column (colonnes parallèles), pour le tableau de bord
  function metaGristDepuisSchema(schema) {
    const T = { id: [], tableId: [], summarySourceTable: [] },
      C = { id: [], parentId: [], colId: [], label: [], type: [], widgetOptions: [], isFormula: [], formula: [] };
    Object.entries((schema && schema.tables) || {}).forEach(([tableId, colonnes], i) => {
      T.id.push(i + 1);
      T.tableId.push(tableId);
      T.summarySourceTable.push(0);
      for (const c of colonnes || []) {
        C.id.push(C.id.length + 1);
        C.parentId.push(i + 1);
        C.colId.push(c.colId);
        C.label.push(c.label || c.colId);
        C.type.push(c.type || "Any");
        C.widgetOptions.push(c.widgetOptions || "");
        C.isFormula.push(!!c.isFormula);
        C.formula.push(c.formula || "");
      }
    });
    return { T, C };
  }
  // Copie de la structure lisible par la personne : celle du personnel, sinon celle des pages publiques
  const copieStructure = (config) => (config && config.valeurs && (config.valeurs.schema_personnel || config.valeurs.schema)) || null;
  async function ouvrir(options = {}) {
    let meta, config, depuisSchema = false;
    try {
      meta = await lireMeta();
      config = await lireConfig(meta);
    } catch (erreur) {
      // compte non propriétaire ou visiteur par lien : pas d'accès aux métadonnées ; structure lue dans Config
      config = await lireConfig();
      if (!copieStructure(config)) throw erreur;
      meta = metaDepuisSchema(copieStructure(config));
      if (!meta[TABLE_CONFIG]) meta[TABLE_CONFIG] = { ref: null, tableId: TABLE_CONFIG, colonnes: { Cle: { colId: "Cle", type: "Text" }, Valeur: { colId: "Valeur", type: "Text" } } };
      depuisSchema = true;
    }
    const reglages = general(config);
    const noms = nomsTables(reglages);
    const assoc = associations(meta, config);
    const ignorees = new Set();
    const table = (famille) => (meta[noms[famille]] ? noms[famille] : null);
    const col = (famille, canonique) => {
      const a = assoc[famille] && assoc[famille][canonique];
      if (a) return a.col;
      // colonne hors contrat : nom tel quel, si elle existe
      const t = meta[noms[famille]];
      return t && t.colonnes[canonique] ? canonique : null;
    };
    // réel → canonique, pour la lecture
    const versCanonique = {};
    for (const famille of Object.keys(COLONNES)) {
      versCanonique[famille] = {};
      for (const [canonique, a] of Object.entries(assoc[famille] || {}))
        if (a.col && a.col !== canonique) versCanonique[famille][a.col] = canonique;
    }
    function traduireLigne(famille, ligne) {
      const map = versCanonique[famille];
      if (!map || !Object.keys(map).length) return ligne;
      const sortie = {};
      for (const [k, v] of Object.entries(ligne)) sortie[map[k] || k] = v;
      return sortie;
    }
    async function lire(famille) {
      const nom = table(famille);
      if (!nom) throw new Error(`La table « ${noms[famille]} » (${(TABLES[famille] || {}).libelle || famille}) n'existe pas dans ce document.`);
      return enLignes(await Donnees.lire(nom)).map((l) => traduireLigne(famille, l));
    }
    async function lireSiPresente(famille) {
      const nom = table(famille);
      if (!nom) return [];
      const t = await Donnees.lireSiPresente(nom);
      return t ? enLignes(t).map((l) => traduireLigne(famille, l)) : [];
    }
    function champsReels(famille, champs) {
      const nom = table(famille),
        sortie = {};
      if (!nom) throw new Error(`La table « ${noms[famille]} » n'existe pas dans ce document.`);
      for (const [k, v] of Object.entries(champs || {})) {
        const c = col(famille, k);
        const colMeta = c && meta[nom].colonnes[c];
        if (!colMeta || (colMeta.isFormula && colMeta.formula)) {
          ignorees.add(`${nom}.${k}`);
          continue;
        }
        sortie[c] = v;
      }
      return sortie;
    }
    const m = {
      meta,
      depuisSchema,
      config,
      general: reglages,
      formation: formation(config),
      noms,
      assoc,
      ignorees,
      options,
      table,
      col,
      a: (famille, canonique) => !!col(famille, canonique),
      lire,
      lireSiPresente,
      traduireLigne,
      ajouter: (famille, champs) => ["AddRecord", table(famille), null, champsReels(famille, champs)],
      modifier: (famille, id, champs) => ["UpdateRecord", table(famille), id, champsReels(famille, champs)],
      supprimer: (famille, id) => ["RemoveRecord", table(famille), id],
      async ecrire(actions) {
        const utiles = actions.filter((a) => !(a[0] === "UpdateRecord" && !Object.keys(a[3] || {}).length));
        if (!utiles.length) return [];
        const resultat = await Donnees.ecrire(utiles);
        return (resultat && resultat.retValues) || resultat || [];
      },
      reglage: (cle) => (config && config.valeurs ? config.valeurs[cle] : undefined),
    };
    return m;
  }

  window.Socle = {
    VERSION,
    TABLE_CONFIG,
    TABLE_ADMIN,
    TABLE_FORMULAIRES,
    DEFAUTS_GENERAL,
    DEFAUTS_FORMATION,
    ELIGIBILITES,
    TABLES,
    COLONNES,
    LIENS,
    ECHELONS,
    STATUTS_STAGE,
    STATUTS_CANDIDAT,
    STATUTS_COUVERTURE,
    COULEURS_STATUT,
    SEUILS,
    FONCTIONS_CIBLES,
    json,
    normaliser,
    typeBase,
    cibleRef,
    typeAttendu,
    typeCompatible,
    formuleDe,
    formuleLien,
    formuleAuteur,
    FORMULES_INIT_ANCIENNES,
    joursApresStage,
    MARQUE,
    lireMeta,
    lireConfig,
    general,
    formation,
    actionConfig,
    ecrireConfig,
    nomsTables,
    associations,
    enLignes,
    ouvrir,
    FAMILLES_PUBLIQUES,
    tablesPubliques,
    metaDepuisSchema,
    metaGristDepuisSchema,
    copieStructure,
  };
})();
