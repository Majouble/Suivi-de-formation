/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Installation »
   ---------------------------------------------------------------------
   Vérifie le document, propose ce qui manque (metier/plan-installation.js), applique les étapes cochées une par une.
   Cartes : actions proposées, page d'administration protégée, noms des tables, association des colonnes.
   Après une application : document relu, copies de la structure rafraîchies, règles d'accès réappliquées si besoin.
   Utilise : Admin, OngletAcces (reappliquerSiBesoin), Socle (planInstallation, appliquer, nomsTables, COLONNES, TABLES,
     ecrireConfig, majCopiesStructure), Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  let plan = null;

  async function contextePlan(etat) {
    const { m } = etat;
    const lire = async (nom) => (etat.meta[nom] ? Socle.enLignes(await Donnees.lireSiPresente(nom)) : []);
    return {
      meta: etat.meta,
      config: etat.config,
      parametresV1: await lire("Parametres_widget"),
      stages: await m.lireSiPresente("stages"),
      utilisateurs: await m.lireSiPresente("utilisateurs"),
      references: await m.lireSiPresente("reference"),
      formulaires: await m.lireSiPresente("formulaires"),
      departements: await m.lireSiPresente("departements"),
    };
  }

  // Page d'administration protégée : une page dont le widget est cette administration, liée à la table Administration
  async function pageAdmin(etat) {
    const tableAdmin = etat.meta[Socle.TABLE_ADMIN];
    if (!tableAdmin) return { etat: "sans-table" };
    const sections = Socle.enLignes(await Donnees.lireSiPresente("_grist_Views_section"));
    const estAdmin = (s) => {
      try {
        const o = JSON.parse(s.options || "{}"),
          vue = o.customView ? JSON.parse(o.customView) : null;
        return vue && /\/admin\/?(\?|#|$)/.test(vue.url || "");
      } catch (_) {
        return false;
      }
    };
    const admins = sections.filter(estAdmin);
    if (admins.some((s) => s.tableRef === tableAdmin.ref)) return { etat: "protegee" };
    return { etat: admins.length ? "non-protegee" : "absente" };
  }
  function adresseAdmin() {
    return location.protocol.startsWith("http") ? location.href.split(/[?#]/)[0] : "https://majouble.github.io/Suivi-de-formation/v2/admin/";
  }
  async function creerPageAdmin(etat) {
    const tref = etat.meta[Socle.TABLE_ADMIN].ref;
    const resultat = await Donnees.ecrire([["CreateViewSection", tref, 0, "custom", null, null]]);
    const retour = (resultat && resultat.retValues && resultat.retValues[0]) || {};
    if (!retour.sectionRef) throw new Error("Grist n'a pas indiqué la vue créée");
    const options = { customView: JSON.stringify({ mode: "url", url: adresseAdmin(), access: "full", widgetOptions: {} }) };
    await Donnees.ecrire([
      ["UpdateRecord", "_grist_Views_section", retour.sectionRef, { options: JSON.stringify(options), title: "Administration" }],
      ["UpdateRecord", "_grist_Views", retour.viewRef, { name: "⚙ Administration" }],
    ]);
  }

  function rendrePlan(zone) {
    const etapes = plan.etapes;
    const auto = etapes.filter((e) => !e.manuel),
      manuelles = etapes.filter((e) => e.manuel);
    const groupes = [...new Set(etapes.map((e) => e.groupe))];
    const bandeau = !auto.length
      ? manuelles.length
        ? `<div class="bandeau attention">Le document a tout ce que le socle peut installer. ${manuelles.length} point${manuelles.length > 1 ? "s" : ""} à vérifier ou corriger dans Grist (ci-dessous).</div>`
        : `<div class="bandeau ok">Le document respecte le socle : rien à installer.</div>`
      : `<div class="bandeau">${auto.length} action${auto.length > 1 ? "s" : ""} proposée${auto.length > 1 ? "s" : ""}. Rien n'est renommé ni supprimé, et la v1 continue de fonctionner. Essayez d'abord sur une copie du document.</div>`;
    zone.querySelector("#plan").innerHTML =
      bandeau +
      groupes
        .map(
          (g) =>
            `<div class="groupe-titre">${esc(g)}</div><ul class="etapes">${etapes
              .map((e, i) => [e, i])
              .filter(([e]) => e.groupe === g)
              .map(
                ([e, i]) =>
                  `<li class="ligne-etape">${
                    e.manuel ? `<span class="manuel" aria-hidden="true">!</span>` : `<input type="checkbox" id="etape-${i}" data-i="${i}" ${e.coche ? "checked" : ""}>`
                  }<label for="etape-${i}"><strong>${esc(e.titre)}</strong><div class="detail">${esc(e.detail || "")}</div></label></li>`,
              )
              .join("")}</ul>`,
        )
        .join("");
    zone.querySelector("#btn-appliquer").disabled = !auto.length;
  }

  function carteNoms(etat) {
    const reglages = Socle.general(etat.config),
      noms = Socle.nomsTables(reglages);
    const lignes = Object.entries(Socle.TABLES)
      .filter(([, t]) => !t.technique)
      .map(
        ([f, t]) =>
          `<tr><td>${esc(t.libelle)}</td><td><input type="text" data-famille="${f}" value="${esc(noms[f])}" aria-label="Table : ${esc(t.libelle)}"></td><td>${
            etat.meta[noms[f]] ? `<span class="badge ok">présente</span>` : `<span class="badge alerte">absente</span>`
          }</td></tr>`,
      )
      .join("");
    return `<section class="carte"><h2>Noms des tables</h2><p class="aide">Le socle reconnaît les tables du document v17 par leur nom. Si une table porte un autre nom dans ce document, indiquez-le ici.</p>
      <table class="liste"><thead><tr><th>Rôle</th><th>Table du document</th><th></th></tr></thead><tbody>${lignes}</tbody></table>
      <div class="boutons"><button class="secondaire" id="btn-noms">Enregistrer les noms</button><span class="statut" id="statut-noms"></span></div></section>`;
  }

  function carteAssociations(etat) {
    const assoc = Socle.associations(etat.meta, etat.config),
      noms = Socle.nomsTables(Socle.general(etat.config));
    const lignes = [];
    for (const [famille, defs] of Object.entries(Socle.COLONNES)) {
      const tableMeta = etat.meta[noms[famille]];
      if (!tableMeta || Socle.TABLES[famille].technique) continue;
      for (const d of defs) {
        const a = assoc[famille][d.id];
        if (a.col && !a.ecart && a.col === d.id) continue;
        if (!a.col && d.creer) continue; // l'installation la crée
        const options = Object.keys(tableMeta.colonnes)
          .map((c) => `<option value="${esc(c)}" ${a.col === c ? "selected" : ""}>${esc(c)}</option>`)
          .join("");
        lignes.push(
          `<tr><td>${esc(noms[famille])}</td><td><code>${esc(d.id)}</code></td><td><select data-famille="${famille}" data-col="${esc(d.id)}" aria-label="Colonne pour ${esc(d.id)}"><option value="">(aucune)</option>${options}</select></td><td>${
            a.ecart ? `<span class="badge attention">${esc(a.ecart)}</span>` : a.col ? "" : `<span class="badge alerte">absente</span>`
          }</td></tr>`,
        );
      }
    }
    if (!lignes.length) return "";
    return `<section class="carte"><h2>Association des colonnes</h2><p class="aide">Colonnes attendues par les widgets qui manquent ou portent un autre nom dans ce document. Choisir la colonne qui tient ce rôle (clé « roles » de Config).</p>
      <table class="liste"><thead><tr><th>Table</th><th>Colonne attendue</th><th>Colonne du document</th><th></th></tr></thead><tbody>${lignes.join("")}</tbody></table>
      <div class="boutons"><button class="secondaire" id="btn-roles">Enregistrer les associations</button><span class="statut" id="statut-roles"></span></div></section>`;
  }

  async function afficher(etat, zone) {
    zone.innerHTML = `<section class="carte"><h2>Actions proposées</h2><p class="aide">Ce qu'il manque pour que le document respecte le socle FPGC v2. Chaque action est appliquée séparément.</p>
      <div id="plan">Lecture du document…</div>
      <div class="boutons"><button class="primaire" id="btn-appliquer">Appliquer la sélection</button><button class="secondaire" id="btn-relire">Relire le document</button><span class="statut" id="statut-plan" role="status"></span></div>
      <div id="journal-installation"></div></section>
      <section class="carte" id="carte-page-admin"></section>
      <div id="cartes-noms"></div>`;
    plan = Socle.planInstallation(await contextePlan(etat));
    rendrePlan(zone);
    const pa = await pageAdmin(etat);
    const cartePage = zone.querySelector("#carte-page-admin");
    cartePage.innerHTML =
      `<h2>Page d'administration protégée</h2>` +
      (pa.etat === "protegee"
        ? `<p class="bandeau ok">La page d'administration est liée à la table ${Socle.TABLE_ADMIN} : les règles d'accès la réservent aux propriétaires.</p>`
        : pa.etat === "sans-table"
          ? `<p class="aide">Après l'installation (table ${Socle.TABLE_ADMIN}), créer ici la page protégée.</p>`
          : `<p class="aide">Cette administration n'est pas encore sur une page liée à la table ${Socle.TABLE_ADMIN}. Créez la page protégée, ouvrez-la, puis supprimez la page actuelle et appliquez les règles (onglet Accès) : les autres comptes ne verront plus l'administration.</p>
             <div class="boutons"><button class="secondaire" id="btn-page-admin">Créer la page protégée</button><span class="statut" id="statut-page-admin"></span></div>`);
    zone.querySelector("#cartes-noms").innerHTML = carteNoms(etat) + carteAssociations(etat);

    zone.querySelector("#btn-relire").onclick = async () => {
      await Admin.recharger();
      await afficher(Admin.etat, zone);
    };
    zone.querySelector("#btn-appliquer").onclick = async () => {
      // dans l'ordre du plan (une colonne formule après les colonnes qu'elle lit), pas dans l'ordre d'affichage par groupe
      const choisies = [...zone.querySelectorAll("#plan input[type=checkbox]:checked")]
        .map((c) => Number(c.dataset.i))
        .sort((a, b) => a - b)
        .map((i) => plan.etapes[i]);
      if (!choisies.length) return;
      const bouton = zone.querySelector("#btn-appliquer");
      bouton.disabled = true;
      Admin.statut(zone.querySelector("#statut-plan"), "Application en cours…");
      let resultats = [],
        suite = { regles: {} };
      try {
        resultats = await Socle.appliquer(choisies);
        suite = await apresChangementDeStructure();
      } catch (erreur) {
        resultats.push({ etape: { titre: "Relecture du document" }, ok: false, erreur: erreur.message || String(erreur) });
      }
      await afficher(Admin.etat, zone);
      zone.querySelector("#journal-installation").innerHTML = `<h3>Dernière application</h3>` + Admin.journal(resultats) + noteSuite(suite);
      const echecs = resultats.filter((r) => !r.ok).length;
      Admin.statut(zone.querySelector("#statut-plan"), echecs ? `${echecs} étape(s) en échec` : "Appliqué.", echecs ? "erreur" : "ok");
    };
    const bPage = zone.querySelector("#btn-page-admin");
    if (bPage)
      bPage.onclick = async () => {
        bPage.disabled = true;
        try {
          await creerPageAdmin(etat);
          Admin.statut(zone.querySelector("#statut-page-admin"), "Page « ⚙ Administration » créée. Ouvrez-la depuis la liste des pages.", "ok");
        } catch (e) {
          Admin.statut(zone.querySelector("#statut-page-admin"), e.message, "erreur");
          bPage.disabled = false;
        }
      };
    zone.querySelector("#btn-noms").onclick = async (e) => {
      const reglages = Socle.general(etat.config),
        tables = {};
      zone.querySelectorAll("input[data-famille]").forEach((i) => {
        const v = i.value.trim();
        if (v && v !== Socle.TABLES[i.dataset.famille].nom) tables[i.dataset.famille] = v;
      });
      await enregistrer(e.target, "#statut-noms", () => Socle.ecrireConfig("general", { ...reglages, tables }));
    };
    const bRoles = zone.querySelector("#btn-roles");
    if (bRoles)
      bRoles.onclick = async (e) => {
        const roles = JSON.parse(JSON.stringify((etat.config && etat.config.valeurs.roles) || {}));
        zone.querySelectorAll("select[data-famille]").forEach((s) => {
          const f = s.dataset.famille;
          roles[f] = roles[f] || {};
          if (s.value && s.value !== s.dataset.col) roles[f][s.dataset.col] = s.value;
          else delete roles[f][s.dataset.col];
        });
        await enregistrer(e.target, "#statut-roles", () => Socle.ecrireConfig("roles", roles));
      };
    // Noms des tables ou association des colonnes : les règles d'accès les lisent, elles sont réappliquées si besoin
    async function enregistrer(bouton, statut, ecrire) {
      bouton.disabled = true;
      try {
        await ecrire();
        const suite = await apresChangementDeStructure();
        await afficher(Admin.etat, zone);
        Admin.statut(zone.querySelector(statut), `Enregistré.${suite.regles.reappliquees ? " Règles d'accès réappliquées." : ""}${suite.regles.erreur ? ` Règles d'accès à réappliquer (onglet Accès) : ${suite.regles.erreur}` : ""}`, suite.regles.erreur ? "erreur" : "ok");
      } catch (erreur) {
        Admin.statut(zone.querySelector(statut), `Non enregistré : ${erreur.message || erreur}`, "erreur");
        bouton.disabled = false;
      }
    }
  }

  // Après une création de tables ou de colonnes : document relu, copies de la structure rafraîchies (pages publiques et
  // personnel), règles d'accès du socle réappliquées si elles étaient posées (une nouvelle colonne, comme un lien
  // personnel, n'est sinon couverte par aucune règle de colonne et reste lisible des camarades de stage)
  async function apresChangementDeStructure() {
    const { m } = await Admin.recharger();
    const copies = Socle.majCopiesStructure ? await Socle.majCopiesStructure(m.noms, m.meta).catch(() => false) : false;
    const regles = window.OngletAcces ? await OngletAcces.reappliquerSiBesoin() : {};
    if (regles.reappliquees) await Admin.recharger();
    return { copies, regles };
  }
  const noteSuite = (suite) =>
    suite.regles.reappliquees
      ? `<p class="aide">Règles d'accès réappliquées pour couvrir les nouvelles colonnes.</p>`
      : suite.regles.erreur
        ? `<div class="bandeau alerte">Règles d'accès à réappliquer à la main (onglet Accès) : ${esc(suite.regles.erreur)}</div>`
        : "";

  Admin.onglet("installation", { afficher });
})();
