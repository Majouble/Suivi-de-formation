# Suivi FPGC — version 2

Ce dossier contient la version de développement des widgets v2, construits sur le socle de PRISME (plan de convergence du 29/11/2026, document de projet `plan-convergence.md`). La v1 (dossiers à la racine du dépôt, production dans `prod/`) reste en service jusqu'à la bascule. La production de la v2 sera dans `prod-v2/` (voir « Mise en production »).

`…` = `https://majouble.github.io/Suivi-de-formation`

| Widget | Page du document | Table de la page | Développement | Production |
|---|---|---|---|---|
| Administration | ⚙ Administration | `Administration` | `…/v2/admin/` | `…/prod-v2/admin/` |
| Accueil | ▶ Accueil | `Config` | `…/v2/accueil/` | `…/prod-v2/accueil/` |
| Gestion des stages | 🔎 Gestion des stages | `BD_Stages2` | `…/v2/gestion-stages/` | `…/prod-v2/gestion-stages/` |
| Tableau de bord | 📊 Tableau de bord | `BD_Stages2` | `…/v2/tableau-de-bord/` | `…/prod-v2/tableau-de-bord/` |
| Formulaire d'inscription | ✒ Formulaire d'inscription | `BD_Stages2` | `…/v2/formulaire-public/` | `…/prod-v2/formulaire-public/` |
| Espace stagiaire | 💼 Espace stagiaire | `Candidats_du_stage` | `…/v2/espace-stagiaire/` | `…/prod-v2/espace-stagiaire/` |
| Enquête de satisfaction | ✅ Enquête de satisfaction | `BD_Stages2` | `…/v2/enquete/` | `…/prod-v2/enquete/` |
| Données personnelles | 💾 Données personnelles | `Config` | `…/v2/donnees-personnelles/` | `…/prod-v2/donnees-personnelles/` |

Chaque widget est un widget Grist « Personnalisé » (Custom), adresse ci-dessus, accès « Accès complet au document » (sauf Données personnelles : « Aucun accès »). Les pages se créent depuis l'administration (onglet Pages), qui retient leur numéro dans `Config › pages`. Un document de production n'utilise que des adresses `…/prod-v2/…`, une copie de test les adresses `…/v2/…` : ne pas mélanger les deux.

## Installer sur une copie du document v17

1. Dupliquer le document de production (avec ses données). Tout essai se fait sur la copie.
2. Ajouter une page avec un widget Personnalisé, lié à n'importe quelle table, adresse `…/v2/admin/`, accès complet.
3. Onglet **Installation** : lire les actions proposées, puis « Appliquer la sélection ». Rien n'est renommé ni supprimé ; les widgets v1 de la copie continuent de fonctionner. Les colonnes d'un autre type que celui attendu sont signalées : la conversion se fait dans Grist, colonne par colonne.
4. « Créer la page protégée » : la page « ⚙ Administration » est liée à la table `Administration`, réservée aux propriétaires. L'ouvrir, puis supprimer la page d'origine.
5. Onglet **Pages** : « Créer les pages absentes et retenir les numéros ».
6. Onglet **Accès** : lire les vérifications, puis « Appliquer les règles ». Les règles en place sont sauvegardées (`Config › acces`) et restaurables ; les règles d'avant le socle sont gardées à part, une fois pour toutes (« Restaurer les règles d'avant le socle »). Ensuite, l'installation, la publication d'un formulaire et le changement des noms ou des associations réappliquent d'eux-mêmes les règles posées par le socle ; à l'ouverture, l'administration signale des règles qui ne correspondent plus.
7. Recette en navigation privée (document de projet `acces.md`, §6), plus : un lien expiré, sans clé ou d'un autre type n'ouvre plus rien et le dit (« Lien plus valable », « Lien invalide ») ; un candidat sans décision voit l'état de sa candidature ; un compte d'échelon « Départemental » ne voit que les stages de ses départements et crée un stage en indiquant son département ; un compte du personnel qui n'est pas propriétaire ouvre la gestion des stages et le tableau de bord ; la colonne `Eligibilite` des candidatures donne le verdict attendu pour un candidat formé dans une autre académie.
8. Onglet **Sécurité** : fiche imprimable pour le RSSI (principe des liens à clé, ce que permet chaque lien, durées, état des règles, anomalies relevées, limites connues, vérifications à faire à la main).

## Mise en production

1. Dans `commun/socle.js`, passer `VERSION` à un numéro sans `alpha` (par exemple `2.0.0 (jj/mm/aaaa)`), puis `node outils/versionner.js` : les pages appellent leurs scripts avec `?v=<version>` et `v2/version.json` donne la version publiée.
2. `sh outils/publier-prod-v2.sh` : `prod-v2/` est recréé à partir de `v2/` (refus si la version contient `alpha`, `beta` ou `dev`).
3. Valider et pousser ; GitHub Pages publie en une à deux minutes.
4. Dans le document, vider le cache (Ctrl+F5) et vérifier le numéro de version (en-tête de l'administration).
5. Retour arrière : `sh outils/revenir-prod-v2.sh <version>`.

## Organisation

```
v2/
├── commun/                 chargé par toutes les pages
│   ├── outils.js           (PRISME) esc, $, stockage, dates à l'heure de Paris
│   ├── donnees.js          (PRISME) toutes les lectures et écritures du document, cache, compteurs
│   ├── theme.js            (PRISME) thème clair ou sombre
│   ├── socle.js            contrat entre le document et les widgets : tables, colonnes attendues, liens, Config, modèle
│   ├── fpgc.css            styles communs (bleu France, formes nettes, thème sombre)
│   ├── metier/             règles partagées : conditions d'affichage des questions (PRISME), schéma public (PRISME)…
│   ├── tableur.js, references.js, menu-deroulant.js, geo.js, geo-fond.js   (PRISME)
│   ├── doc-fpgc.js         accès au document des widgets repris de la v1 (noms du v17 traduits par le socle,
│   │                       Parametres_widget remplacé par Config et les colonnes de chaque stage)
│   ├── normalisation.js    (v1) mise en forme des saisies, doublons de candidatures
│   ├── metier/formulaires-defaut.js   questions par défaut (v1) des formulaires de recrutement et d'enquête
├── admin/                  administration : installation, accès, pages, formulaires, tableau de bord, configuration, sécurité
│   └── metier/             plan d'installation, règles d'accès de référence
├── gestion-stages/         gestion des stages (v1 reprise) : fondations/, domaines/ (un fichier par onglet), demarrage.js
├── formulaire-public/      formulaire d'inscription (v1 reprise)
├── enquete/                enquête de satisfaction (v1 reprise)
├── espace-stagiaire/       espace stagiaire (v1 repris)
├── accueil/                page d'accueil (v1 reprise)
├── donnees-personnelles/   mention d'information RGPD (v1)
├── tableau-de-bord/        tableau de bord commun (PRISME) : tableau.js, modules/, widget de lecture
└── vendor/                 bibliothèques tierces à version figée (voir vendor/README.md)
```

Les widgets repris de la v1 gardent leur interface ; leurs lectures et écritures passent par `commun/doc-fpgc.js`. La gestion des stages (3 600 lignes en v1) est découpée en un fichier par domaine ; ces fichiers forment un seul script (noms partagés, chargés dans l'ordre de `index.html`).

Les fichiers marqués (PRISME) sont des copies de PRISME 2.63.0-alpha.1 (dépôt Majouble/test-formulaire, commit `b014711`). Un correctif de PRISME utile ici se reporte à la main et se note dans le CHANGELOG.

## Règles

1. Un widget ne lit jamais une colonne par son nom en dur : il passe par le modèle du socle (`Socle.ouvrir()`), qui traduit les noms canoniques (ceux du document v17) vers les colonnes réelles et ignore à l'écriture une colonne absente.
2. Un réglage commun au document s'écrit dans la table `Config`, sous la clé de son module. Un réglage propre à une page reste dans les options du widget. Une donnée propre à un stage va dans une colonne de la table des stages.
3. Lectures et écritures : par `Donnees` ou le modèle du socle, jamais par `grist.docApi` directement.
4. Dates et heures : toujours à l'heure de Paris (`Outils.dates`).
5. Chaque widget affiche son numéro de version.

## Tables du socle et clés de Config

| Table | Rôle | Créée par |
|---|---|---|
| `Config` (Cle, Valeur JSON, Modifie_le) | Réglages de tous les modules | Installation |
| `Administration` | Table vide qui porte la page d'administration | Installation |
| `Formulaires` (Nom, Genre, Table, Brouillon, Publie…) | Formulaires de recrutement et d'enquête (une question de recrutement cochée « Effacée après le stage » s'efface depuis l'onglet Clôture de la gestion des stages) | Installation |

| Clé de Config | Contenu |
|---|---|
| `general` | Noms des tables (s'ils diffèrent du v17), validité des liens après le stage (jours), lien de décharge |
| `formation` | Niveaux de formation (code à deux chiffres dans la référence d'un stage, niveau prérequis) et seuil d'assiduité de la mention « Formé » ; lus par la formule `Candidats_du_stage.Eligibilite`, mise à jour à l'enregistrement |
| `roles` | Associations colonne attendue → colonne du document, choisies à la main |
| `pages` | Numéro de chaque page des widgets (liens calculés, accueil) |
| `acces` | Sauvegarde des règles avant la dernière application, sauvegarde d'origine (règles d'avant le socle, jamais écrasée), choix des tables annexes |
| `schema` | Copie de la structure des tables lue par les pages publiques (les visiteurs par lien ne lisent pas les métadonnées de Grist) |
| `schema_personnel` | Copie de la structure de toutes les tables sauf `Administration`, lue par les comptes du personnel qui ne sont pas propriétaires (Grist leur cache aussi les métadonnées quand la structure est réservée aux propriétaires) |
| `tableau_de_bord` | Tableau de bord commun (brouillon et version publiée) |

## Tests

```sh
cd tests-v2
npm install
node verifier.js               # toute la suite, comparée aux journaux de référence (tests-v2/references/)
node verifier.js admin-acces   # un scénario
```

Faux Grist en mémoire (`tests-v2/mock.js`, repris de PRISME, complété des contrôles des règles d'accès de la v1) et document d'essai à la structure du v17 (`tests-v2/donnees/document-v17.js`, données fictives). Aucun essai n'a tourné sur un vrai serveur Grist.

## Journal des versions

[`CHANGELOG.md`](CHANGELOG.md).
