# Journal des versions — Suivi FPGC v2

## 2.0.0-alpha.1 (30/11/2026) — socle, installation, accès

- Lot 0 : dossier `v2/` ; socle commun de PRISME 2.63.0-alpha.1 copié à version figée (`outils.js`, `donnees.js`, `theme.js`, `tableur.js`, `references.js`, `menu-deroulant.js`, `geo.js`, `geo-fond.js`, conditions d'affichage, schéma public) ; ESLint, Prettier, `versionner.js`, `publier-prod-v2.sh`, `revenir-prod-v2.sh` ; tests Playwright sur faux Grist (`tests-v2/`).
- Lot 1 : `commun/socle.js` (contrat FPGC : tables, colonnes attendues aux noms du v17, liens, Config, modèle qui traduit les noms et ignore les colonnes absentes à l'écriture) ; administration, onglet Installation (plan d'installation : tables du socle, colonnes manquantes, formules de validité des liens et liens calculés par `SELF_HYPERLINK`, reprise de `Parametres_widget` dans `Config`, configuration des formulaires recopiée dans chaque stage, échelon des comptes ; types différents signalés, jamais convertis) ; page d'administration protégée ; noms des tables et association des colonnes ; onglet Configuration (réglages généraux, export et import).
- Lot 2 : onglet Accès (règles de la v1 reprises de `gestion-acces.js`, plus liens à échéance, échelon départemental, tables `Config`, `Formulaires`, `Administration`) ; sauvegarde dans `Config › acces`, restauration ; réapplication automatique quand les règles posées par le socle ne correspondent plus ; onglet Pages (création des pages des widgets, numéros dans `Config › pages`).
- Lot 3 : table `Formulaires` et onglet Formulaires (questions modifiables sans code, colonnes créées à la publication, règles réappliquées) ; formulaires par défaut créés par l'installation (questions de la v1, désormais en un seul endroit : `commun/metier/formulaires-defaut.js`) ; formulaire d'inscription et enquête repris de la v1 sur le socle (`commun/doc-fpgc.js`) ; pages publiques lisibles par un visiteur par lien (structure lue dans `Config › schema`).
- Lot 4 : gestion des stages reprise de la v1 et découpée en 17 fichiers ; sous-groupes (`BD_Stages2.Sous_groupes`) et couleurs des intervenants (`Intervenants_du_stage.Couleur`) rangés dans le document au lieu des options du widget ; carte « Diffusion » (département de formation, formulaires du stage, validité des liens) ; l'écran « Tables » renvoie à l'administration.
- Lot 5 : espace stagiaire repris de la v1 sur le socle.
- Lot 6 : tableau de bord commun repris de PRISME (atelier dans l'administration, widget de lecture lié à la table des stages, chacun sur son périmètre) ; premier tableau créé par l'installation.
- Lot 7 : page d'accueil reprise (une seule carte « Tableau de bord »), mention RGPD, onglet Pages (pages créées et numérotées par l'administration, liens calculés mis à jour).

## 2.0.0-alpha.1 (suite, 30/11/2026) — reprise du pilotage académique de la v1

- Indicateurs de pilotage calculés par Grist (colonnes formules posées par l'installation, marquées « Socle FPGC v2 ») :
  - établissements : postes à former (cible automatique de la v1 : un poste par fonction de direction, ajustable dans `Cibles_fonction_overrides`), postes occupés par une personne formée (au plus la cible de chaque fonction), personnels formés, taux de couverture ;
  - académies (`Reference`) et départements : sommes et taux, repère bon / à surveiller / critique (seuils de la v1 : 90 % et 70 %) ;
  - stages : année scolaire, stagiaires formés, réponses et taux de réponse à l'enquête ; candidatures : année scolaire ;
  - objectifs prévisionnels : stages clôturés, personnels formés, taux et repères de réalisation.
- Référentiel `Departements` (code, nom, académie), rempli par l'installation à partir du fond de carte : comptes DSDEN (liste proposée dans `Utilisateurs.Departements`), département d'un stage, indicateurs par département.
- Tableau « Pilotage de la formation » (20 blocs) ajouté au tableau de bord commun par l'installation (`admin/metier/tableau-pilotage.js`) : chiffres clés, couverture par département et par académie, carte des établissements, formés par fonction, progression annuelle, objectifs, réponse aux enquêtes.
- Règles d'accès : référentiel des départements (académie, DSDEN), établissements par `Libelle_academie` et nom de département, indicateurs d'une académie visibles d'elle seule et du national.
- Contrat du socle corrigé : colonnes réelles de `Etablissements_education_nationale` (`UAI`, `Code_departement`, `Libelle_academie`…), `Cibles_fonction_overrides`, `Objectifs_previsionnels.Annee` en texte (« 2026-2027 »).
- Installation : étapes appliquées dans l'ordre du plan ; une colonne formule qui lit une table absente n'est pas proposée.
- Tests : `tests-v2/formules.py`, interprète des formules du socle (sous-ensemble de Grist), et scénario `indicateurs`.

## 2.0.0-alpha.2 (13/12/2026) — revue de code, sécurité des liens, nouvelles fonctions

Branche `v2-revue-ameliorations`, issue de la revue de code du 13/12/2026 (rapport dans le projet).

Corrections :
- Comptes du personnel qui ne sont pas propriétaires : quand la structure est réservée aux propriétaires (règle par défaut `user.Access != OWNER → -CRUDS`), Grist leur refuse `_grist_Tables` et `_grist_Tables_column` ; la gestion des stages et le tableau de bord lisent alors la structure dans une copie `Config › schema_personnel` (toutes les tables sauf `Administration`), rafraîchie avec `schema` à l'installation, à la publication d'un formulaire, à l'application des règles et à l'ouverture de l'administration.
- Règles d'accès : une candidature envoyée par le lien de recrutement ne peut porter ni décision (statut autre que « Candidat » ou « Liste d'attente »), ni sous-groupe, ni échéance de lien ; les colonnes des clés de recrutement et d'enquête ne sont plus lisibles par un visiteur muni d'une autre clé ; une note d'enquête par module est liée au stage de l'enquête (colonne pont `Satisfaction_modules.Stage_de_l_enquete`) ; `Preferences_tableau_bord` reçoit les règles de la v1 ; `Config › roles` lisible des pages publiques (associations de colonnes).
- Lien personnel : valable seulement pour une candidature retenue (« Stagiaire » ou « Formé ») d'un stage qui n'est pas annulé ; un candidat sans décision ne voit, par son lien, que l'état de sa candidature. Validité de 0 jour après le stage acceptée ; valeur vide ou invalide : 30 jours.
- Formules : `Auteur` ne plante plus quand le lien ne porte pas la clé attendue (`getattr`) et l'installation met à jour les formules d'initialisation du socle ; dates de début et de fin lues que la colonne soit de type Date ou Date et heure.
- Installation : les règles posées par le socle sont réappliquées après chaque changement de structure (installation, noms des tables, associations, formulaires) ; bandeau à l'ouverture de l'administration quand elles ne correspondent plus ; la colonne `Departements` des comptes garde ses options d'affichage.
- Accès : la sauvegarde d'origine (règles d'avant le socle) n'est jamais écrasée ; bouton « Restaurer les règles d'avant le socle ».
- Formulaires : une deuxième publication ne recrée plus les colonnes déjà créées (modèle relu avant publication).
- Configuration : l'export ne contient plus les copies de structure, l'URL du document ni les noms de tables locaux ; l'import ne remplace les associations de colonnes que sur demande ; la validité des liens est vérifiée (entier de 0 à 365).
- Émargement : colonne `Jour` (et non `Date`) ; volume horaire de l'attestation compté par stagiaire (créneaux communs et ceux de son sous-groupe), avertissement quand un stagiaire sans sous-groupe a un planning par groupe.
- Espace stagiaire : planning filtré sur les créneaux communs et ceux du sous-groupe ; stagiaire reconnu même quand ses camarades sont visibles (cellules masquées par les règles) ; « Se souvenir de moi » décoché par défaut.
- Administration, tableau de bord : retrait des types de page propres à PRISME (carte, extraction) et d'un code mort ; adresse des widgets par défaut corrigée.
- Réglages enregistrés par les widgets repris de la v1 relus aussitôt (plus de valeur périmée après enregistrement).

Nouvelles fonctions :
- Gestion des stages, onglet Préparation : carte « Liens du stage » (recrutement et enquête : ouvert, fermé, échéance ; liens personnels valables) et « Nouvelle clé » pour révoquer un lien diffusé par erreur.
- Gestion des stages, onglet Stagiaires : export CSV pour publipostage (une ligne par candidat avec son lien personnel, sa validité et son échéance ; formules neutralisées) ; liste d'attente (places à proposer, premiers en attente dans l'ordre d'arrivée, « Remonter en candidature »), repère des candidatures sans décision depuis plus de 15 jours.
- Enquête : avertissement avant une seconde réponse depuis le même navigateur.
- Administration, onglet Sécurité : fiche imprimable pour le RSSI (principe, ce que permet chaque lien, durées, état des règles, anomalies : clés courtes ou en double, liens sans échéance, liens personnels prolongés de plus d'un an).

Tests : scénario `revue-securite` (copie de structure du personnel, gestion des stages et tableau de bord ouverts par un compte non propriétaire, validité des liens personnels par `formules.py`, candidat sans décision, stagiaire et camarades masqués, publipostage, liste d'attente, fiche Sécurité) ; journaux de référence mis à jour pour les changements voulus.

## 2.0.0-alpha.3 (14/12/2026) — revue du 14/12, spécifications réinterrogées

Branche `claude/project-thread-i13i01`, issue de `v2-revue-ameliorations` : revue de code du 14/12/2026 et spécifications confrontées à PRISME, MAESTRO et à la gestion de projet (rapport dans le projet).

Corrections :
- Règles d'accès : une clé de lien vide ne donne plus accès à la première ligne dont la colonne de clé est vide (chaque condition exige d'abord la clé du lien).
- Pages publiques : un lien refusé par les règles (expiré, sans clé, d'un autre type) n'affiche plus d'erreur technique, mais « Lien plus valable » (espace stagiaire) ou « Lien invalide » (recrutement, enquête) ; un candidat sans décision voit l'état de sa candidature même quand le planning et l'émargement lui sont refusés ; questions lues seulement quand le formulaire s'affiche ; lien « Données personnelles » vers la page d'information.
- Gestion des stages : création d'un stage avec son département de formation (départements de l'académie proposés), sans quoi un compte départemental ne pouvait pas créer de stage.
- Formules : échéances du recrutement, de l'enquête et du lien personnel, année scolaire, calculées au jour de Paris, que la colonne soit de type Date ou Date et heure.
- Résultats de l'enquête : moyennes sur les seules notes de 1 à 5 (une note facultative laissée vide ne compte plus pour 0).
- Formulaires : publication refusée tant qu'une question « Établissement (UAI) » n'a pas ses deux colonnes.
- Installation : le nombre de tables prévues ne compte que les étapes cochées ; une formule qui lit une table absente, ou une colonne qui ne sera pas créée, n'est pas proposée et le plan le signale.

Nouvelles fonctions :
- Éligibilité calculée par Grist sur tout l'annuaire et tout l'historique des candidatures : colonne formule `Candidats_du_stage.Eligibilite` (sans prérequis, prérequis suivi, déjà formé à ce niveau, inconnu de l'annuaire, prérequis non trouvé), affichée dans la liste des candidatures et reprise par le verdict de la gestion des stages, qui ne voyait que les candidatures de son périmètre.
- Administration, onglet Configuration : niveaux de formation (code à deux chiffres de la référence de stage, niveau prérequis) et seuil d'assiduité de la mention « Formé », dans `Config › formation` ; la formule d'éligibilité suit à l'enregistrement.
- Réponses utiles au seul déroulement du stage (naissance, téléphone, logistique, tailles) : case « Effacée après le stage » dans l'éditeur des formulaires de recrutement (formulaires publiés avant : questions du socle cochées d'office) ; onglet Clôture de la gestion des stages : nombre de candidatures qui en contiennent encore et bouton « Effacer ces réponses », une fois le stage clôturé ou annulé.
- Espace stagiaire sur téléphone : planning lu créneau par créneau, sans défilement horizontal.

Tests : scénario `revue-specifications` ; le faux Grist bloque désormais vraiment les tables refusées à un visiteur (drapeaux `__VISITEUR__` et `__VISIBLES__` lus à chaque lecture) ; journaux de référence mis à jour pour les changements voulus.

Limite connue : les formules du socle et les règles d'accès nomment les colonnes par leur nom canonique (celui du v17) ; une colonne associée à la main sous un autre nom n'y est pas traduite.
