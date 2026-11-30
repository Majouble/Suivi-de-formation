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
