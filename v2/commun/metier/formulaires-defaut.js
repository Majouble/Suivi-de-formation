/* =====================================================================
   Suivi FPGC v2 — questions par défaut des formulaires de recrutement et d'enquête
   ---------------------------------------------------------------------
   Reprises à l'identique de la v1 (QUESTIONS_RECRUTEMENT de formulaire-public.js, QUESTIONS_SATISFACTION
   d'enquete-satisfaction.js), où elles étaient recopiées dans plusieurs widgets. En v2, les formulaires vivent dans
   la table Formulaires (onglet Formulaires de l'administration) ; cette liste ne sert qu'à créer les formulaires
   par défaut et de repli tant que la table est vide.
   Format d'une question : { id, categorie, libelle, type (Texte, TexteLong, Choix, Date, DateHeure, Case à cocher,
   EtablissementUAI, Lien, Note5), optionsChoix ("a;b;c"), optionsSource ("academies"), colonneCible
   (colonneCibleNom / colonneCibleUai pour EtablissementUAI), obligatoireParDefaut, obligatoireFixe, ordre,
   dependsOn: { question, equals }, urlOption, temporaire (réponse utile au seul déroulement du stage : effacée après
   sa clôture, depuis l'onglet Clôture de la gestion des stages) }.
   Définit : window.FormulairesDefaut = { recrutement, enquete, ECHELLE_MODULE, TYPES, completer }.
   ===================================================================== */
(function () {
  "use strict";
  const recrutement = [
  { id: 'academie', categorie: 'Identité professionnelle', libelle: "Académie d'affectation", type: 'Choix', optionsSource: 'academies', colonneCible: 'Academie_d_affectation', obligatoireParDefaut: true, ordre: 10 },
  { id: 'etablissement', categorie: 'Identité professionnelle', libelle: "Établissement d'affectation", type: 'EtablissementUAI', colonneCibleNom: 'Nom_etablissement_d_affectation', colonneCibleUai: 'UAI_etablissement_d_affectation', obligatoireParDefaut: true, ordre: 20 },
  { id: 'fonction', categorie: 'Identité professionnelle', libelle: 'Fonction', type: 'Choix', optionsChoix: "Proviseur;Proviseur adjoint;Principal;Principal adjoint;Directeur d'école;Secrétaire général;Autre", colonneCible: 'Fonction', obligatoireParDefaut: true, ordre: 25 },
  { id: 'grade', categorie: 'Identité professionnelle', libelle: 'Grade', type: 'Texte', colonneCible: 'Grade_long', obligatoireParDefaut: true, ordre: 30 },
  { id: 'discipline', categorie: 'Identité professionnelle', libelle: "Discipline d'exercice", type: 'Texte', colonneCible: 'Discipline_d_exercice', obligatoireParDefaut: false, ordre: 40 },
  { id: 'date_naissance', categorie: 'Identité professionnelle', libelle: 'Date de naissance', type: 'Date', colonneCible: 'Date_de_naissance', obligatoireParDefaut: true, temporaire: true, ordre: 50 },
  { id: 'lieu_naissance', categorie: 'Identité professionnelle', libelle: 'Lieu de naissance', type: 'Texte', colonneCible: 'Lieu_de_naissance', obligatoireParDefaut: true, temporaire: true, ordre: 60 },
  { id: 'telephone', categorie: 'Identité professionnelle', libelle: 'Numéro de téléphone portable', type: 'Texte', colonneCible: 'Telephone_portable', obligatoireParDefaut: true, temporaire: true, ordre: 70 },
  { id: 'transport', categorie: 'Logistique du séjour', libelle: 'Mode de transport', type: 'Choix', optionsChoix: 'Train;Voiture personnelle;Covoiturage;Avion;Autre', colonneCible: 'Mode_transport', obligatoireParDefaut: false, temporaire: true, ordre: 80 },
  { id: 'transport_gare', categorie: 'Logistique du séjour', libelle: "Gare d'arrivée", type: 'Texte', colonneCible: 'Gare_arrivee', obligatoireParDefaut: false, temporaire: true, ordre: 81, dependsOn: { question: 'transport', equals: 'Train' } },
  { id: 'transport_vehicule', categorie: 'Logistique du séjour', libelle: 'Véhicule — marque, modèle, couleur', type: 'Texte', colonneCible: 'Vehicule_marque_modele_couleur', obligatoireParDefaut: false, temporaire: true, ordre: 82, dependsOn: { question: 'transport', equals: 'Voiture personnelle' } },
  { id: 'transport_immat', categorie: 'Logistique du séjour', libelle: 'Immatriculation du véhicule', type: 'Texte', colonneCible: 'Vehicule_immatriculation', obligatoireParDefaut: false, temporaire: true, ordre: 83, dependsOn: { question: 'transport', equals: 'Voiture personnelle' } },
  { id: 'date_heure_arrivee', categorie: 'Logistique du séjour', libelle: "Date et heure d'arrivée prévues", type: 'DateHeure', colonneCible: 'Date_heure_arrivee', obligatoireParDefaut: false, temporaire: true, ordre: 90 },
  { id: 'date_heure_depart', categorie: 'Logistique du séjour', libelle: 'Date et heure de départ prévues', type: 'DateHeure', colonneCible: 'Date_heure_depart', obligatoireParDefaut: false, temporaire: true, ordre: 91 },
  { id: 'hebergement', categorie: 'Logistique du séjour', libelle: "Besoin d'un hébergement sur place", type: 'Case à cocher', colonneCible: 'Besoin_hebergement', obligatoireParDefaut: false, temporaire: true, ordre: 100 },
  { id: 'regime', categorie: 'Logistique du séjour', libelle: 'Régime alimentaire particulier / allergies', type: 'Texte', colonneCible: 'Regime_alimentaire', obligatoireParDefaut: false, temporaire: true, ordre: 110 },
  { id: 'droit_image', categorie: 'Droits', libelle: "Droit à l'image", type: 'Choix', optionsChoix: 'Accepte;Refuse', colonneCible: 'Droit_a_limage', obligatoireParDefaut: true, ordre: 120 },
  { id: 'taille_haut', categorie: 'Habillement', libelle: 'Taille du haut (treillis)', type: 'Texte', colonneCible: 'Taille_haut_treillis', obligatoireParDefaut: true, temporaire: true, ordre: 130 },
  { id: 'taille_pantalon', categorie: 'Habillement', libelle: 'Taille du pantalon (treillis)', type: 'Texte', colonneCible: 'Taille_pantalon_treillis', obligatoireParDefaut: true, temporaire: true, ordre: 140 },
  { id: 'decharge', categorie: 'Décharge de responsabilité', libelle: 'Décharge de responsabilité à lire, signer et apporter le jour du stage', type: 'Lien', colonneCible: null, urlOption: true, obligatoireParDefaut: false, ordre: 150 },
  ];
  const enquete = [
  { id: 'globale', libelle: 'Note globale de satisfaction (1 à 5)', type: 'Note5', colonneCible: 'Note_globale', obligatoireFixe: true, ordre: 10 },
  { id: 'intervenants', libelle: 'Note sur les intervenants / formateurs (1 à 5)', type: 'Note5', colonneCible: 'Note_intervenants', obligatoireParDefaut: true, ordre: 20 },
  { id: 'contenu', libelle: 'Note sur le contenu pédagogique (1 à 5)', type: 'Note5', colonneCible: 'Note_contenu', obligatoireParDefaut: true, ordre: 30 },
  { id: 'logistique', libelle: 'Note sur la logistique — hébergement, restauration, transport (1 à 5)', type: 'Note5', colonneCible: 'Note_logistique', obligatoireParDefaut: true, ordre: 40 },
  { id: 'rythme', libelle: 'Le rythme de la formation (horaires, pauses) était-il adapté ?', type: 'Choix', optionsChoix: 'Pas du tout adapté;Peu adapté;Adapté;Tout à fait adapté', colonneCible: 'Rythme_adapte', obligatoireParDefaut: false, ordre: 50 },
  { id: 'duree', libelle: 'La durée du stage était-elle adaptée ?', type: 'Choix', optionsChoix: 'Trop courte;Adaptée;Trop longue', colonneCible: 'Duree_adaptee', obligatoireParDefaut: false, ordre: 60 },
  { id: 'recommandation', libelle: 'Recommanderiez-vous ce stage à un collègue ?', type: 'Choix', optionsChoix: 'Oui;Non;Peut-être', colonneCible: 'Recommanderiez_vous', obligatoireParDefaut: false, ordre: 70 },
  { id: 'commentaire', libelle: 'Commentaire libre (points forts, améliorations suggérées)', type: 'TexteLong', colonneCible: 'Commentaire', obligatoireParDefaut: false, ordre: 80 },
  ];
  // Échelle des réponses par module du planning (enquête) : « Le module … répond à mes besoins professionnels ».
  const ECHELLE_MODULE = ["Tout à fait d'accord", "Plutôt d'accord", "Plutôt en désaccord", "Totalement en désaccord"];
  // Types de questions et type de la colonne Grist créée pour une nouvelle question
  const TYPES = {
    Texte: "Text",
    TexteLong: "Text",
    Choix: "Choice",
    Date: "Date",
    DateHeure: "DateTime:Europe/Paris",
    "Case à cocher": "Bool",
    Note5: "Numeric",
    EtablissementUAI: "Text",
    Lien: null,
  };
  // Formulaire de recrutement publié avant l'option « Effacée après le stage » : ses questions du socle la reprennent
  // (une case décochée depuis vaut false et reste décochée)
  function completer(questions) {
    const socle = Object.fromEntries(recrutement.map((q) => [q.id, q]));
    return questions.map((q) => (q.temporaire === undefined && socle[q.id] ? { ...q, temporaire: !!socle[q.id].temporaire } : q));
  }
  window.FormulairesDefaut = { recrutement, enquete, ECHELLE_MODULE, TYPES, completer };
})();
