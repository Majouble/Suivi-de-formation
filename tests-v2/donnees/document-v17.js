// Document d'essai : structure du document de production « Suivi FPGC - v17 » (09/11/2026), données fictives.
// Format du faux Grist (mock.js) : métadonnées en colonnes (_grist_Tables, _grist_Tables_column) et __data.
// documentV17({ vierge, sansColonne: ["Table.Colonne", …], enPlus: { Table: [[colonne, type, formule]] } })
"use strict";

const TABLES = {
  Reference: [["Academie"], ["Code_academique"], ["Departements", "Any", "None"], ["Niveau_du_stage", "Choice"]],
  Utilisateurs: [["Email"], ["Nom"], ["Academie", "Ref:Reference"], ["Est_national", "Bool", "$Academie.Academie == 'National'"]],
  BD_Stages2: [
    ["Reference_de_stage"],
    ["Intitule"],
    ["Description"],
    ["Date_de_debut_de_session", "DateTime:Europe/Paris"],
    ["Date_de_fin_de_session", "DateTime:Europe/Paris"],
    ["Academie_de_formation", "Ref:Reference"],
    ["Niveau_du_stage", "Ref:Reference"],
    ["Statut_du_stage", "Choice"],
    ["Effectif_theorique", "Int"],
    ["Public_cible", "Choice"],
    ["Internat", "Bool"],
    ["Stage_modele_source", "Ref:BD_Stages2"],
    ["UUID"],
    ["Satisfaction_UUID"],
    ["Formulaire_URL"],
    ["Satisfaction_URL"],
  ],
  Candidats_du_stage: [
    ["Stage", "Ref:BD_Stages2"],
    ["Nom"],
    ["Prenom"],
    ["Mel"],
    ["Statut", "Choice"],
    ["Sous_groupe"],
    ["Fonction"],
    ["Academie_d_affectation"],
    ["UAI_etablissement_d_affectation"],
    ["Nom_etablissement_d_affectation"],
    ["References_de_stage"],
    ["UUID_personnel"],
    ["Lien_personnel"],
    ["Stage_UUID", "Text", "$Stage.UUID"],
    ["Academie_du_stage", "Ref:Reference", "$Stage.Academie_de_formation"],
  ],
  Intervenants_du_stage: [
    ["Stage", "Ref:BD_Stages2"],
    ["Nom"],
    ["Contact"],
    ["Role_specialite"],
    ["Organisme"],
    ["Type", "Choice"],
    ["Sous_groupe"],
    ["Confirme", "Bool"],
    ["Academie_du_stage", "Ref:Reference", "$Stage.Academie_de_formation"],
  ],
  Planning_du_stage: [
    ["Stage", "Ref:BD_Stages2"],
    ["Jour", "Date"],
    ["Heure_de_debut"],
    ["Duree", "Numeric"],
    ["Titre"],
    ["Modalite"],
    ["Intervenant", "Ref:Intervenants_du_stage"],
    ["Categorie"],
    ["Categorie_prerequise"],
    ["Academie_du_stage", "Ref:Reference", "$Stage.Academie_de_formation"],
  ],
  Emargement_du_stage: [
    ["Stage", "Ref:BD_Stages2"],
    ["Candidat", "Ref:Candidats_du_stage"],
    ["Date", "Date"],
    ["Demi_journee", "Choice"],
    ["Present", "Bool"],
    ["Academie_du_stage", "Ref:Reference", "$Stage.Academie_de_formation"],
  ],
  Administration_et_logistique: [
    ["Reference_de_stage", "Ref:BD_Stages2"],
    ["Lieu"],
    ["Nombre_de_personnes_hebergees"],
    ["Nombre_de_personnes_restaurees"],
    ["Cout_hebergement"],
    ["Cout_restauration"],
    ["Cout_transport", "Numeric"],
    ["Cout_total", "Numeric", "($Cout_hebergement or 0) + ($Cout_restauration or 0) + ($Cout_transport or 0)"],
    ["Academie_du_stage", "Ref:Reference", "$Reference_de_stage.Academie_de_formation"],
  ],
  Enquete_de_satisfaction: [
    ["Stage", "Ref:BD_Stages2"],
    ["Date_de_reponse", "DateTime:Europe/Paris"],
    ["Note_globale", "Numeric"],
    ["Note_intervenants", "Numeric"],
    ["Note_contenu", "Numeric"],
    ["Note_logistique", "Numeric"],
    ["Commentaire"],
    ["Academie_du_stage", "Ref:Reference", "$Stage.Academie_de_formation"],
  ],
  Satisfaction_modules: [["Enquete", "Ref:Enquete_de_satisfaction"], ["Titre_module"], ["Reponse", "Any"]],
  Annuaire_FPGC: [
    ["Nom"],
    ["Prenom"],
    ["Mel"],
    ["Academie_d_affectation", "Ref:Reference"],
    ["Fonction"],
    ["References_de_stage"],
    ["UAI_etablissement_d_affectation"],
  ],
  Modules_de_formation: [["Titre"], ["Niveau"], ["Type", "Choice"], ["Jour_indicatif", "Int"], ["Demi_journee", "Choice"], ["Duree_minutes_cadres", "Int"], ["Duree_minutes_directeurs", "Int"], ["Description"], ["Ordre", "Int"]],
  Parametres_widget: [["Cle"], ["Valeur"]],
  Preferences_tableau_bord: [["Academie", "Ref:Reference"], ["Blocs"], ["Disposition"]],
  Objectifs_previsionnels: [["Academie", "Ref:Reference"], ["Annee"], ["Stages_prevus", "Int"], ["Personnels_a_former_prevus", "Int"]],
  Cibles_fonction_overrides: [["Academie", "Ref:Reference"], ["UAI_etablissement"], ["Fonction"], ["Cible", "Int"]],
  Etablissements_education_nationale: [
    ["UAI"],
    ["Nom_etablissement"],
    ["Type_etablissement"],
    ["Code_departement"],
    ["Libelle_departement"],
    ["Code_academie"],
    ["Libelle_academie", "Ref:Reference"],
    ["Statut_public_prive"],
    ["Latitude", "Numeric"],
    ["Longitude", "Numeric"],
    ["Actif", "Bool"],
  ],
  Legende_circonscriptions: [["Nom"]],
  Mentions_RPGD: [["Texte"]],
  Table1: [["A"], ["B"]],
};

const jour = (iso) => Date.parse(iso) / 1000;

const DONNEES = {
  Reference: [
    { Academie: "Lyon", Code_academique: "10", Departements: "001 - Ain, 042 - Loire, 069 - Rhône" },
    { Academie: "Dijon", Code_academique: "07", Departements: "021 - Côte-d'Or, 058 - Nièvre, 071 - Saône-et-Loire, 089 - Yonne" },
    { Academie: "National", Code_academique: "99" },
    { Niveau_du_stage: "F1" },
    { Niveau_du_stage: "F2" },
  ],
  Utilisateurs: [
    { Email: "lyon@ac-lyon.fr", Nom: "Agent Lyon", Academie: 1 },
    { Email: "dijon@ac-dijon.fr", Nom: "Agent Dijon", Academie: 2 },
    { Email: "national@education.gouv.fr", Nom: "Agent national", Academie: 3 },
  ],
  BD_Stages2: [
    {
      Reference_de_stage: "1003122626",
      Intitule: "F1 Lyon décembre",
      Date_de_debut_de_session: jour("2026-12-03T08:00:00+01:00"),
      Date_de_fin_de_session: jour("2026-12-05T17:00:00+01:00"),
      Academie_de_formation: 1,
      Niveau_du_stage: 4,
      Statut_du_stage: "Brouillon",
      Effectif_theorique: 2,
      UUID: "cle-recrutement-lyon",
      Satisfaction_UUID: "cle-enquete-lyon",
    },
    {
      Reference_de_stage: "0712012626",
      Intitule: "F1 Dijon janvier",
      Date_de_debut_de_session: jour("2027-01-12T08:00:00+01:00"),
      Date_de_fin_de_session: jour("2027-01-14T17:00:00+01:00"),
      Academie_de_formation: 2,
      Niveau_du_stage: 4,
      Statut_du_stage: "Brouillon",
      Effectif_theorique: 20,
      UUID: "cle-recrutement-dijon",
      Satisfaction_UUID: "cle-enquete-dijon",
    },
    {
      Reference_de_stage: "1015032626",
      Intitule: "F1 Lyon mars 2026",
      Date_de_debut_de_session: jour("2026-03-15T08:00:00+01:00"),
      Date_de_fin_de_session: jour("2026-03-17T17:00:00+01:00"),
      Academie_de_formation: 1,
      Niveau_du_stage: 4,
      Statut_du_stage: "Clôturé",
      Effectif_theorique: 20,
      UUID: "cle-recrutement-mars",
      Satisfaction_UUID: "cle-enquete-mars",
    },
  ],
  Candidats_du_stage: [
    { Stage: 1, Nom: "MARTIN", Prenom: "Claire", Mel: "claire.martin@ac-lyon.fr", Statut: "Stagiaire", Sous_groupe: "A", UUID_personnel: "cle-claire" },
    { Stage: 1, Nom: "DURAND", Prenom: "Paul", Mel: "paul.durand@ac-lyon.fr", Statut: "Candidat" },
    { Stage: 3, Nom: "BERNARD", Prenom: "Anne", Mel: "a.bernard@ac-lyon.fr", Statut: "Formé" },
    { Stage: 3, Nom: "PETIT", Prenom: "Luc", Mel: "l.petit@ac-lyon.fr", Statut: "Formé" },
    { Stage: 3, Nom: "BLANC", Prenom: "Eva", Mel: "e.blanc@ac-lyon.fr", Statut: "Formé" },
  ],
  Intervenants_du_stage: [{ Stage: 1, Nom: "Mme Formatrice", Type: "Formateur", Sous_groupe: "A" }],
  Planning_du_stage: [{ Stage: 1, Jour: jour("2026-12-03T00:00:00Z"), Heure_de_debut: "09:00", Duree: 1.5, Titre: "Définition de la crise", Intervenant: 1 }],
  Modules_de_formation: [{ Titre: "Définition de la crise", Niveau: "F1", Type: "Obligatoire", Ordre: 1 }],
  Etablissements_education_nationale: [
    { UAI: "0690001A", Nom_etablissement: "École Jean Macé", Type_etablissement: "Ecole", Code_departement: "069", Libelle_departement: "Rhône", Code_academie: "10", Libelle_academie: 1, Latitude: 45.75, Longitude: 4.85, Actif: true },
    { UAI: "0690002B", Nom_etablissement: "Collège Ampère", Type_etablissement: "Collège", Code_departement: "069", Libelle_departement: "Rhône", Code_academie: "10", Libelle_academie: 1, Latitude: 45.76, Longitude: 4.83, Actif: true },
    { UAI: "0690003C", Nom_etablissement: "Lycée du Parc", Type_etablissement: "Lycée", Code_departement: "069", Libelle_departement: "Rhône", Code_academie: "10", Libelle_academie: 1, Latitude: 45.77, Longitude: 4.85, Actif: true },
    { UAI: "0010001D", Nom_etablissement: "Collège de Bourg", Type_etablissement: "Collège", Code_departement: "001", Libelle_departement: "Ain", Code_academie: "10", Libelle_academie: 1, Latitude: 46.2, Longitude: 5.22, Actif: true },
    { UAI: "0010002E", Nom_etablissement: "Collège fermé", Type_etablissement: "Collège", Code_departement: "001", Libelle_departement: "Ain", Code_academie: "10", Libelle_academie: 1, Actif: false },
    { UAI: "0690099Z", Nom_etablissement: "Circonscription Lyon 1", Type_etablissement: "Service Administratif", Code_departement: "069", Libelle_departement: "Rhône", Code_academie: "10", Libelle_academie: 1, Actif: true },
    { UAI: "0210001F", Nom_etablissement: "Lycée Carnot", Type_etablissement: "Lycée", Code_departement: "021", Libelle_departement: "Côte-d'Or", Code_academie: "07", Libelle_academie: 2, Actif: true },
  ],
  Annuaire_FPGC: [
    { Nom: "BERNARD", Prenom: "Anne", Mel: "a.bernard@ac-lyon.fr", Academie_d_affectation: 1, Fonction: "Directeur d'école", UAI_etablissement_d_affectation: "0690001A" },
    { Nom: "PETIT", Prenom: "Luc", Mel: "l.petit@ac-lyon.fr", Academie_d_affectation: 1, Fonction: "Principal", UAI_etablissement_d_affectation: "0690002B" },
    { Nom: "ROUX", Prenom: "Marc", Mel: "m.roux@ac-lyon.fr", Academie_d_affectation: 1, Fonction: "Principal", UAI_etablissement_d_affectation: "0690002B" },
    { Nom: "FAURE", Prenom: "Julie", Mel: "j.faure@ac-lyon.fr", Academie_d_affectation: 1, Fonction: "Adjoint gestionnaire", UAI_etablissement_d_affectation: "0690002B" },
    { Nom: "BLANC", Prenom: "Eva", Mel: "e.blanc@ac-lyon.fr", Academie_d_affectation: 1, Fonction: "Proviseur", UAI_etablissement_d_affectation: "0690003C" },
    { Nom: "GIRARD", Prenom: "Tom", Mel: "t.girard@ac-dijon.fr", Academie_d_affectation: 2, Fonction: "Proviseur adjoint", UAI_etablissement_d_affectation: "0210001F" },
  ],
  Cibles_fonction_overrides: [{ Academie: 1, UAI_etablissement: "0690003C", Fonction: "Proviseur adjoint", Cible: 2 }],
  Objectifs_previsionnels: [
    { Academie: 1, Annee: "2026-2027", Stages_prevus: 4, Personnels_a_former_prevus: 40 },
    { Academie: 1, Annee: "2025-2026", Stages_prevus: 2, Personnels_a_former_prevus: 20 },
  ],
  Enquete_de_satisfaction: [{ Stage: 3, Note_globale: 4 }, { Stage: 3, Note_globale: 5 }],
  Parametres_widget: [
    { Cle: "formulaireConfig", Valeur: JSON.stringify({ 1: { questions: ["fonction", "telephone"] } }) },
    { Cle: "satisfactionConfig", Valeur: JSON.stringify({ 1: { modules: true } }) },
    { Cle: "dechargeUrl", Valeur: "https://exemple.fr/decharge.pdf" },
    { Cle: "baseUrlDocument", Valeur: "https://grist.numerique.gouv.fr/o/docs/abc123" },
    { Cle: "pageIdFormulairePublic", Valeur: "12" },
    { Cle: "pageIdEspaceStagiaire", Valeur: "14" },
    { Cle: "pageIdEnqueteSatisfaction", Valeur: "15" },
  ],
};

function documentV17(options = {}) {
  const sans = new Set(options.sansColonne || []);
  const _grist_Tables = { id: [], tableId: [], primaryViewId: [], summarySourceTable: [] };
  const _grist_Tables_column = { id: [], parentId: [], colId: [], type: [], label: [], isFormula: [], formula: [], widgetOptions: [] };
  const __data = {};
  let tid = 0,
    cid = 0;
  const tables = options.vierge ? {} : JSON.parse(JSON.stringify(TABLES));
  for (const [t, cols] of Object.entries(options.enPlus || {})) tables[t] = (tables[t] || []).concat(cols);
  for (const [tableId, cols] of Object.entries(tables)) {
    tid++;
    _grist_Tables.id.push(tid);
    _grist_Tables.tableId.push(tableId);
    _grist_Tables.primaryViewId.push(0);
    _grist_Tables.summarySourceTable.push(0);
    const data = (__data[tableId] = { id: [] });
    for (const [colId, type = "Text", formule = ""] of cols) {
      if (sans.has(`${tableId}.${colId}`)) continue;
      cid++;
      _grist_Tables_column.id.push(cid);
      _grist_Tables_column.parentId.push(tid);
      _grist_Tables_column.colId.push(colId);
      _grist_Tables_column.type.push(type);
      _grist_Tables_column.label.push(colId);
      _grist_Tables_column.isFormula.push(!!formule);
      _grist_Tables_column.formula.push(formule);
      _grist_Tables_column.widgetOptions.push("");
      data[colId] = [];
    }
    (options.vierge ? [] : DONNEES[tableId] || []).forEach((ligne, i) => {
      data.id.push(i + 1);
      for (const c of Object.keys(data)) if (c !== "id") data[c].push(ligne[c] === undefined ? null : ligne[c]);
    });
  }
  return { _grist_Tables, _grist_Tables_column, __data };
}

module.exports = { documentV17, TABLES, jour };
