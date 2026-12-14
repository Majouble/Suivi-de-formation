/* =====================================================================
   PRISME — règles métier : schéma public (accès par lien)
   [Repris de PRISME 2.63.0-alpha.1 — dépôt Majouble/test-formulaire, commit b014711. Correctifs reportés à la main.]
   ---------------------------------------------------------------------
   Une personne ouverte par un lien d'établissement ne peut pas lire les métadonnées de Grist (_grist_Tables_column…) :
   le widget de saisie lit alors une copie des colonnes utiles, rangée dans la clé « schema » de Config (lisible par les
   établissements). La copie est rafraîchie à la publication d'un formulaire, à l'ouverture de l'onglet Établissements
   et à l'application des règles d'accès.
   Chargé par la page d'administration et par la fiche établissement (structure des tables lisible par les partenaires),
   après commun/socle.js.
   Suivi FPGC v2 : seconde copie « schema_personnel » (toutes les tables sauf la page d'administration) pour les comptes
   du personnel qui ne sont pas propriétaires : Grist leur cache aussi les métadonnées quand la règle par défaut du
   document ferme tout. Les règles d'accès la laissent lisible par le personnel seulement (jamais par un lien).

   Définit (sur window.Socle) : instantaneSchema, majSchemaPublic, majSchemaPersonnel, majCopiesStructure.
   Utilise (window.Socle) : ecrireConfig, lireConfig.
   Utilise aussi : Donnees (lecture et écriture du document).
   ===================================================================== */
(function () {
  "use strict";

  const { ecrireConfig, lireConfig } = window.Socle;

  async function instantaneSchema(tables) {
    const [tablesGrist, colonnesGrist] = await Promise.all([
      Donnees.lire("_grist_Tables"),
      Donnees.lire("_grist_Tables_column"),
    ]);
    const schema = {};
    for (const tableId of [...new Set(tables)].filter(Boolean).sort()) {
      const idTable = tablesGrist.id[tablesGrist.tableId.indexOf(tableId)];
      if (idTable == null) continue;
      schema[tableId] = colonnesGrist.id
        .map((_, i) => i)
        .filter(
          (i) =>
            colonnesGrist.parentId[i] === idTable &&
            colonnesGrist.colId[i] !== "manualSort" &&
            !String(colonnesGrist.colId[i]).startsWith("gristHelper"),
        )
        .sort((a, b) => ((colonnesGrist.parentPos || [])[a] || 0) - ((colonnesGrist.parentPos || [])[b] || 0))
        .map((i) => {
          const colonneAffichee = (colonnesGrist.visibleCol || [])[i],
            positionAffichee = colonneAffichee ? colonnesGrist.id.indexOf(colonneAffichee) : -1;
          return {
            colId: colonnesGrist.colId[i],
            label: colonnesGrist.label[i] || "",
            type: colonnesGrist.type[i] || "Any",
            widgetOptions: colonnesGrist.widgetOptions[i] || "",
            isFormula: !!colonnesGrist.isFormula[i],
            formula: colonnesGrist.formula[i] || "",
            description: (colonnesGrist.description || [])[i] || "",
            visibleCol: positionAffichee >= 0 ? colonnesGrist.colId[positionAffichee] : "",
          };
        });
    }
    return schema;
  }
  // Écrit la copie sous la clé donnée si elle a changé ; renvoie true si écrite. Sans droit d'écriture : silencieux.
  async function ecrireCopie(cle, tables) {
    try {
      const config = await lireConfig(),
        schema = await instantaneSchema(tables);
      const avant = config && config.valeurs[cle] && config.valeurs[cle].tables;
      if (JSON.stringify(avant || null) === JSON.stringify(schema)) return false;
      await ecrireConfig(cle, { tables: schema, maj: new Date().toISOString() });
      return true;
    } catch (_) {
      return false;
    }
  }
  const majSchemaPublic = (tables) => ecrireCopie("schema", tables);
  // Toutes les tables du document, sauf la page d'administration, les tables cachées et les tables de résumé
  async function majSchemaPersonnel() {
    try {
      const tablesGrist = await Donnees.lire("_grist_Tables");
      const tables = tablesGrist.tableId.filter(
        (t, i) => t && t !== window.Socle.TABLE_ADMIN && !t.startsWith("GristHidden") && !(tablesGrist.summarySourceTable || [])[i],
      );
      return await ecrireCopie("schema_personnel", tables);
    } catch (_) {
      return false;
    }
  }
  // Les deux copies : tables des pages publiques (plus les tables v1 qu'elles lisent encore), tout pour le personnel
  async function majCopiesStructure(noms, meta) {
    const v1 = Object.keys(meta || {}).filter((t) => t === "Parametres_widget");
    const publique = await majSchemaPublic([...window.Socle.tablesPubliques(noms), ...v1]);
    const personnel = await majSchemaPersonnel();
    return publique || personnel;
  }

  Object.assign(window.Socle, {
    instantaneSchema,
    majSchemaPublic,
    majSchemaPersonnel,
    majCopiesStructure,
  });
})();
