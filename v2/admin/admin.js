/* =====================================================================
   Suivi FPGC v2 — administration : démarrage, onglets, état partagé
   ---------------------------------------------------------------------
   Page réservée aux propriétaires du document (table Administration, voir l'onglet Accès).
   Chaque onglet s'enregistre : Admin.onglet("installation", { afficher(etat) }) ; afficher est appelé à chaque
   ouverture de l'onglet, avec l'état relu du document : { m (Socle.ouvrir), meta, config }.
   Définit : window.Admin = { onglet, demarrer, recharger, etat, statut, journal }.
   ===================================================================== */
(function () {
  "use strict";
  const { $, esc } = Outils;
  const onglets = {};
  let courant = "installation";
  const Admin = {
    etat: null,
    onglet(id, module) {
      onglets[id] = module;
    },
    // relit le document (structure, Config) ; toutes les lectures repartent du serveur
    async recharger() {
      Donnees.viderCache();
      Donnees.oublierStructure();
      const m = await Socle.ouvrir();
      Admin.etat = { m, meta: m.meta, config: m.config };
      return Admin.etat;
    },
    async afficher(id) {
      courant = id || courant;
      document.querySelectorAll("nav[role=tablist] button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.onglet === courant)));
      document.querySelectorAll("main[role=tabpanel]").forEach((p) => (p.hidden = p.id !== courant));
      const module = onglets[courant],
        zone = $(courant);
      if (!module) {
        zone.innerHTML = `<div class="bandeau">Onglet en préparation.</div>`;
        return;
      }
      try {
        if (!Admin.etat) await Admin.recharger();
        await module.afficher(Admin.etat, zone);
      } catch (erreur) {
        console.error(erreur);
        zone.innerHTML = `<div class="bandeau alerte">Erreur : ${esc(erreur.message || erreur)}</div>`;
      }
    },
    statut(element, texte, type) {
      if (!element) return;
      element.textContent = texte || "";
      element.className = `statut ${type || ""}`;
    },
    // liste <ul class="journal"> à partir des résultats de Socle.appliquer
    journal(resultats) {
      return `<ul class="journal">${resultats
        .map((r) => `<li class="${r.ok ? "ok" : "erreur"}">${r.ok ? "✓" : "✗"} ${esc(r.etape.titre)}${r.ok ? "" : ` — ${esc(r.erreur)}`}</li>`)
        .join("")}</ul>`;
    },
    async demarrer() {
      $("version").textContent = `v${Socle.VERSION}`;
      SocleTheme.bouton($("theme-bouton"));
      grist.ready({ requiredAccess: "full" });
      const boutons = [...document.querySelectorAll("nav[role=tablist] button")];
      boutons.forEach((b, i) => {
        b.addEventListener("click", () => Admin.afficher(b.dataset.onglet));
        // flèches gauche / droite entre les onglets (navigation au clavier)
        b.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          const suivant = boutons[(i + (e.key === "ArrowRight" ? 1 : boutons.length - 1)) % boutons.length];
          suivant.focus();
          suivant.click();
        });
      });
      try {
        await Admin.recharger();
      } catch (erreur) {
        $("refus").hidden = false;
        $("refus").textContent = `Le document ne peut pas être lu : ${erreur.message || erreur}. Le widget doit avoir l'accès complet au document (« Accès complet au document » dans ses options).`;
        return;
      }
      await Admin.afficher("installation");
    },
  };
  window.Admin = Admin;
})();
