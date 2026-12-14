/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Pages »
   ---------------------------------------------------------------------
   Les pages du document qui portent un widget v2 : reconnues d'après l'adresse de leur widget, créées au besoin
   (CreateViewSection, comme la page protégée de PRISME), leur numéro rangé dans Config › pages. Ces numéros servent
   aux liens calculés par Grist (SELF_HYPERLINK) et à la page d'accueil : il n'y a plus de clé « pageId… » à saisir.
   Chaque page est liée à une table que ses visiteurs peuvent lire : sinon Grist affiche sans prévenir la première
   page accessible (constat de la v1, 39e échange).
   Utilise : Admin, Socle (ouvrir, ecrireConfig, planInstallation, appliquer), OngletAcces, Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;

  // cle (Config › pages) → widget, table de la page, titre, accès du widget
  const PAGES = [
    { cle: "accueil", dossier: "accueil", famille: "config", titre: "▶ Accueil", acces: "full", detail: "Page d'accueil et sommaire du document (personnel)." },
    { cle: "gestion", dossier: "gestion-stages", famille: "stages", titre: "🔎 Gestion des stages", acces: "full", detail: "Stages, candidatures, planning, émargement, clôture." },
    { cle: "tableauDeBord", dossier: "tableau-de-bord", famille: "stages", titre: "📊 Tableau de bord", acces: "full", detail: "Tableau de bord commun : chacun voit son périmètre." },
    { cle: "recrutement", dossier: "formulaire-public", famille: "stages", titre: "✒ Formulaire d'inscription", acces: "full", detail: "Page ouverte par le lien de recrutement d'un stage." },
    { cle: "stagiaire", dossier: "espace-stagiaire", famille: "candidats", titre: "💼 Espace stagiaire", acces: "full", detail: "Page ouverte par le lien personnel d'un stagiaire." },
    { cle: "enquete", dossier: "enquete", famille: "stages", titre: "✅ Enquête de satisfaction", acces: "full", detail: "Page ouverte par le lien d'enquête d'un stage." },
    { cle: "donneesPersonnelles", dossier: "donnees-personnelles", famille: "config", titre: "💾 Données personnelles", acces: "none", detail: "Mention d'information RGPD, liée depuis les pages publiques." },
  ];

  function base() {
    const ici = location.protocol.startsWith("http") ? location.href.split(/[?#]/)[0] : "";
    const m = ici.match(/^(.*\/)admin\/?(index\.html)?$/);
    return m ? m[1] : "https://majouble.github.io/Suivi-de-formation/v2/";
  }
  const urlDe = (page) => `${base()}${page.dossier}/`;

  // Sections Custom Widget existantes : { url, sectionRef, viewRef, tableRef }
  async function sectionsWidgets() {
    const sections = Socle.enLignes(await Donnees.lireSiPresente("_grist_Views_section"));
    return sections
      .map((s) => {
        try {
          const o = JSON.parse(s.options || "{}"),
            vue = o.customView ? JSON.parse(o.customView) : null;
          return vue && vue.url ? { url: vue.url, sectionRef: s.id, viewRef: s.parentId, tableRef: s.tableRef } : null;
        } catch (_) {
          return null;
        }
      })
      .filter(Boolean);
  }
  const correspond = (url, page) => new RegExp(`/${page.dossier}/?(index\\.html)?(\\?|#|$)`).test(url);

  async function afficher(etat, zone) {
    const m = etat.m;
    const pages = m.reglage("pages") || {};
    const sections = await sectionsWidgets();
    const vues = Socle.enLignes(await Donnees.lireSiPresente("_grist_Views"));
    const nomVue = (id) => (vues.find((v) => v.id === id) || {}).name || "";
    const lignes = PAGES.map((p) => {
      const trouvees = sections.filter((s) => correspond(s.url, p));
      const enregistree = pages[p.cle];
      const v1 = enregistree && !trouvees.some((s) => s.viewRef === enregistree);
      return { p, trouvees, enregistree, v1 };
    });
    zone.innerHTML = `<section class="carte"><h2>Pages des widgets</h2>
      <p class="aide">Pages du document qui portent un widget de la v2. Adresse des widgets : <code>${esc(base())}</code>. Une page créée ici est ajoutée à la fin de la liste des pages de Grist : la déplacer ensuite à la souris si besoin.</p>
      <table class="liste"><thead><tr><th>Page</th><th>Dans le document</th><th>Numéro enregistré</th><th></th></tr></thead><tbody>${lignes
        .map(
          ({ p, trouvees, enregistree, v1 }) => `<tr><td><strong>${esc(p.titre)}</strong><div class="aide">${esc(p.detail)}</div></td>
            <td>${trouvees.length ? trouvees.map((s) => `page ${s.viewRef} « ${esc(nomVue(s.viewRef))} »`).join("<br>") : `<span class="badge attention">absente</span>`}</td>
            <td>${enregistree ? `${enregistree}${v1 ? ` <span class="badge attention">page de la v1</span>` : ""}` : "—"}</td>
            <td>${
              trouvees.length
                ? trouvees[0].viewRef !== enregistree
                  ? `<button class="secondaire" data-retenir="${p.cle}" data-vue="${trouvees[0].viewRef}">Retenir la page ${trouvees[0].viewRef}</button>`
                  : `<span class="badge ok">à jour</span>`
                : m.table(p.famille)
                  ? `<button class="secondaire" data-creer="${p.cle}">Créer la page</button>`
                  : `<span class="aide">table ${esc(m.noms[p.famille])} absente</span>`
            }</td></tr>`,
        )
        .join("")}</tbody></table>
      <div class="boutons"><button class="primaire" id="btn-pages-toutes">Créer les pages absentes et retenir les numéros</button><span class="statut" id="statut-pages" role="status"></span></div>
      <p class="aide">Pendant la coexistence avec la v1, un numéro « page de la v1 » vient de Parametres_widget : les liens calculés pointent vers la page v1. Créer la page v2 puis la retenir pour basculer ce lien.</p></section>`;

    const statut = zone.querySelector("#statut-pages");
    async function creer(page) {
      const tref = m.meta[m.table(page.famille)].ref;
      const res = await Donnees.ecrire([["CreateViewSection", tref, 0, "custom", null, null]]);
      const r = (res && res.retValues && res.retValues[0]) || {};
      if (!r.sectionRef) throw new Error("Grist n'a pas indiqué la vue créée");
      const options = { customView: JSON.stringify({ mode: "url", url: urlDe(page), access: page.acces, widgetOptions: {} }) };
      await Donnees.ecrire([
        ["UpdateRecord", "_grist_Views_section", r.sectionRef, { options: JSON.stringify(options), title: page.titre.replace(/^\S+\s/, "") }],
        ["UpdateRecord", "_grist_Views", r.viewRef, { name: page.titre }],
      ]);
      return r.viewRef;
    }
    // après un changement de pages : formules des liens mises à jour (plan d'installation), règles réappliquées
    async function suites(nouvelles) {
      await Socle.ecrireConfig("pages", { ...(m.reglage("pages") || {}), ...nouvelles });
      const etatNeuf = await Admin.recharger();
      const plan = Socle.planInstallation({ meta: etatNeuf.meta, config: etatNeuf.config });
      const formules = plan.etapes.filter((e) => e.id.startsWith("formules-"));
      if (formules.length) await Socle.appliquer(formules);
      if (window.OngletAcces) await OngletAcces.reappliquerSiBesoin();
      const relu = await Admin.recharger();
      // formules des liens changées : copies de la structure à jour
      if (formules.length && Socle.majCopiesStructure) await Socle.majCopiesStructure(relu.m.noms, relu.m.meta).catch(() => {});
    }
    zone.querySelectorAll("[data-retenir]").forEach(
      (b) =>
        (b.onclick = async () => {
          await suites({ [b.dataset.retenir]: Number(b.dataset.vue) });
          await afficher(Admin.etat, zone);
        }),
    );
    zone.querySelectorAll("[data-creer]").forEach(
      (b) =>
        (b.onclick = async () => {
          b.disabled = true;
          try {
            const page = PAGES.find((p) => p.cle === b.dataset.creer);
            const vue = await creer(page);
            await suites({ [page.cle]: vue });
            await afficher(Admin.etat, zone);
          } catch (e) {
            Admin.statut(statut, e.message, "erreur");
          }
        }),
    );
    zone.querySelector("#btn-pages-toutes").onclick = async (e) => {
      e.target.disabled = true;
      Admin.statut(statut, "Création des pages…");
      try {
        const nouvelles = {};
        for (const { p, trouvees } of lignes) {
          if (trouvees.length) nouvelles[p.cle] = trouvees[0].viewRef;
          else if (m.table(p.famille)) nouvelles[p.cle] = await creer(p);
        }
        await suites(nouvelles);
        await afficher(Admin.etat, zone);
        Admin.statut(zone.querySelector("#statut-pages"), "Pages créées et numéros enregistrés. Liens et règles mis à jour.", "ok");
      } catch (err) {
        Admin.statut(statut, err.message, "erreur");
        e.target.disabled = false;
      }
    };
  }

  window.OngletPages = { PAGES, afficher };
  Admin.onglet("pages", { afficher });
})();
