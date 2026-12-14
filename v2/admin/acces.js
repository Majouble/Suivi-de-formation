/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Accès »
   ---------------------------------------------------------------------
   Compare les règles d'accès du document à la configuration de référence (metier/regles-acces.js), les applique en
   un seul lot (Grist valide tout ou refuse tout), après avoir sauvegardé les règles en place dans Config › acces ;
   restaure une sauvegarde. Deux sauvegardes : « sauvegarde » (règles en place juste avant la dernière application) et
   « sauvegarde_origine » (règles d'avant la première application du socle, jamais écrasée ensuite : la réapplication
   automatique ne doit pas faire perdre le seul retour possible à la configuration d'origine).
   Réservé aux propriétaires : Grist ne communique les règles qu'à eux.
   Définit : window.OngletAcces = { afficher, appliquer, reappliquerSiBesoin, etatRegles } (reappliquerSiBesoin : appelé
   après la publication d'un formulaire, la création d'une page ou l'installation ; etatRegles : bandeau d'ouverture).
   Utilise : Admin, Socle (ACCES, lireConfig, ecrireConfig), Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  const A = Socle.ACCES;

  async function etatAcces(m) {
    const acl = await A.lireRegles();
    const reglageAcces = m.reglage("acces") || {};
    const annexes = reglageAcces.tablesAnnexes || {};
    const plan = A.comparer(m.meta, m.noms, acl, annexes);
    return { acl, plan, annexes, sauvegarde: reglageAcces.sauvegarde || null, origine: reglageAcces.sauvegarde_origine || null, reglageAcces };
  }
  const poseesParLeSocle = (acl) => acl.rules.some((r) => String(r.memo || "").startsWith(A.MEMO));

  // Sauvegarde (lot séparé, avant : Grist contrôle les écritures d'un lot avec les règles encore en vigueur), puis règles
  async function appliquer(m, annexes) {
    const etat = await etatAcces(m);
    if (annexes) etat.annexes = annexes;
    const plan = A.comparer(m.meta, m.noms, etat.acl, etat.annexes);
    const { actions, stats } = A.actionsApplication(etat.acl, plan);
    if (m.meta[Socle.TABLE_CONFIG]) {
      const config = await Socle.lireConfig(),
        avant = A.instantane(etat.acl);
      // règles d'origine : celles d'avant le socle (prises une fois pour toutes), sinon la plus ancienne sauvegarde connue
      const origine = etat.origine || (poseesParLeSocle(etat.acl) ? etat.sauvegarde : avant) || null;
      await Donnees.ecrire([Socle.actionConfig(config, "acces", { ...etat.reglageAcces, tablesAnnexes: etat.annexes, sauvegarde: avant, sauvegarde_origine: origine, applique_le: new Date().toISOString() })]);
    }
    await Donnees.ecrire(actions);
    // les copies de la structure (pages publiques, personnel) suivent les colonnes : rafraîchies avec les règles
    if (Socle.majCopiesStructure) await Socle.majCopiesStructure(m.noms, m.meta).catch(() => {});
    return stats;
  }

  // Règles déjà posées par le socle mais plus à jour (nouvelle colonne, nouvelle table…) : réappliquées d'office
  async function reappliquerSiBesoin() {
    try {
      const m = await Socle.ouvrir();
      const etat = await etatAcces(m);
      if (!poseesParLeSocle(etat.acl) || etat.plan.aJour) return { reappliquees: false };
      await appliquer(m);
      return { reappliquees: true };
    } catch (erreur) {
      return { reappliquees: false, erreur: erreur.message || String(erreur) };
    }
  }

  // État résumé pour le bandeau de l'administration : règles du socle en place, conformes ou non
  async function etatRegles() {
    const etat = await etatAcces(await Socle.ouvrir());
    return { poseesParLeSocle: poseesParLeSocle(etat.acl), aJour: etat.plan.aJour };
  }

  const noms = { C: "Créer", R: "Lire", U: "Modifier", D: "Supprimer", S: "Structure" };
  function permissions(perms, bits) {
    const c = A.canonPerms(perms, bits),
      val = {};
    let mode = "";
    for (const ch of c) {
      if (ch === "+" || ch === "-") mode = ch;
      else val[ch] = mode;
    }
    return bits
      .filter((b) => val[b])
      .map((b) => `<span class="badge ${val[b] === "+" ? "ok" : "alerte"}" title="${noms[b]} : ${val[b] === "+" ? "autorisé" : "refusé"}">${val[b] === "+" ? "✓" : "✗"} ${noms[b]}</span>`)
      .join(" ");
  }

  async function afficher(etatAdmin, zone) {
    const m = etatAdmin.m;
    zone.innerHTML = `<div class="bandeau">Lecture des règles d'accès…</div>`;
    let etat;
    try {
      etat = await etatAcces(m);
    } catch (erreur) {
      zone.innerHTML = `<div class="bandeau alerte">Les règles d'accès ne peuvent pas être lues : ${esc(erreur.message || erreur)}. Seuls les propriétaires du document y ont accès.</div>`;
      return;
    }
    const { plan } = etat;
    const verifs = await A.verifier(m, plan);
    const bloquants = verifs.filter((v) => v.niveau === "bloquant");
    const ecarts = plan.comparaisons.filter((c) => c.statut !== "ok").length + plan.aRetirer.length + (plan.uaIdentiques ? 0 : 1);
    const statut = plan.aJour
      ? `<div class="bandeau ok">Les règles du document sont conformes à la configuration de référence.</div>`
      : `<div class="bandeau ${bloquants.length ? "alerte" : "attention"}">${ecarts} écart(s) avec la configuration de référence${plan.pontsACreer.length + plan.pontsAModifier.length ? `, ${plan.pontsACreer.length + plan.pontsAModifier.length} colonne(s) pont à créer ou corriger` : ""}.${bloquants.length ? " Corriger d'abord les points bloquants ci-dessous." : ""}</div>`;
    const lignesVerif = verifs.map((v) => `<li class="${v.niveau === "ok" ? "ok" : v.niveau === "bloquant" ? "alerte" : "attention"}"><strong>${esc(v.titre)}</strong>${v.detail ? ` — ${esc(v.detail)}` : ""}</li>`).join("");
    const tables = plan.comparaisons
      .map((c) => {
        const bits = A.bitsPour(c.colIds, c.tableId);
        const badge = c.statut === "ok" ? `<span class="badge ok">conforme</span>` : c.statut === "nouveau" ? `<span class="badge attention">à poser</span>` : `<span class="badge alerte">différente</span>`;
        return `<details class="regles-table"><summary>${esc(c.libelle)}${c.colIds !== "*" ? ` <span class="version">(${esc(c.colIds.split(",").length)} colonnes)</span>` : ""} ${badge}</summary>
          <div style="padding:0 10px 10px"><p class="aide">${esc(c.description || "")}</p>
          <table class="liste"><thead><tr><th>Condition</th><th>Droits</th><th>Qui</th></tr></thead><tbody>${c.rules
            .map((r) => `<tr><td>${esc(r.formula || "(tous les autres)")}</td><td>${permissions(r.perms, bits)}</td><td>${esc(r.label || "")}</td></tr>`)
            .join("")}</tbody></table>
          ${c.statut === "diff" ? `<p class="aide">Règles actuelles : ${c.actuelles.length}. Elles seront remplacées.</p>` : ""}</div></details>`;
      })
      .join("");
    const annexes = plan.tablesAnnexes.length
      ? `<section class="carte"><h2>Tables annexes</h2><p class="aide">Tables du document hors du socle : choisir qui y accède.</p><table class="liste"><tbody>${plan.tablesAnnexes
          .map(
            (t) =>
              `<tr><td>${esc(t)}</td><td><select data-annexe="${esc(t)}" aria-label="Accès à ${esc(t)}">${Object.entries(A.MODELES_ANNEXES)
                .map(([k, mod]) => `<option value="${k}" ${(etat.annexes[t] || "national") === k ? "selected" : ""}>${esc(mod.libelle)}</option>`)
                .join("")}</select></td></tr>`,
          )
          .join("")}</tbody></table></section>`
      : "";
    zone.innerHTML = `${statut}
      <section class="carte"><h2>Vérifications</h2><ul class="verif">${lignesVerif}</ul>
        <div class="boutons"><button class="primaire" id="btn-appliquer-acces" ${bloquants.length ? "disabled" : ""}>${plan.aJour ? "Réappliquer les règles" : "Appliquer les règles"}</button>
        <button class="secondaire" id="btn-restaurer" ${etat.sauvegarde ? "" : "disabled"}>Restaurer la dernière sauvegarde${dateSauvegarde(etat.sauvegarde)}</button>
        ${etat.origine && JSON.stringify(etat.origine.rules) !== JSON.stringify((etat.sauvegarde || {}).rules) ? `<button class="secondaire" id="btn-restaurer-origine">Restaurer les règles d'avant le socle${dateSauvegarde(etat.origine)}</button>` : ""}
        <span class="statut" id="statut-acces" role="status"></span></div>
        <p class="aide">Toujours essayer d'abord sur une copie du document, puis vérifier les liens en navigation privée (voir le guide de recette, acces.md §6).</p></section>
      ${annexes}
      <section class="carte"><h2>Règles par table</h2><p class="aide">Chaque table commence par les propriétaires et se termine par « Tous les autres → refus ». L'ordre compte : Grist s'arrête à la première règle qui décide.</p>
        <p class="aide">Attributs utilisateur : ${plan.ref.userAttributes.map((u) => `<code>user.${esc(u.name)}</code>`).join(", ")} ${plan.uaIdentiques ? `<span class="badge ok">conformes</span>` : `<span class="badge attention">à poser</span>`}</p>
        ${tables}</section>`;
    const statutEl = zone.querySelector("#statut-acces");
    zone.querySelector("#btn-appliquer-acces").onclick = async (e) => {
      e.target.disabled = true;
      Admin.statut(statutEl, "Application…");
      const choixAnnexes = { ...etat.annexes };
      zone.querySelectorAll("select[data-annexe]").forEach((s) => (choixAnnexes[s.dataset.annexe] = s.value));
      try {
        const stats = await appliquer(m, choixAnnexes);
        await Admin.recharger();
        await afficher(Admin.etat, zone);
        Admin.statut(zone.querySelector("#statut-acces"), `Règles appliquées : ${stats.reglesAjoutees} règle(s) posée(s), ${stats.ponts} colonne(s) pont. Sauvegarde des anciennes règles dans Config › acces.`, "ok");
      } catch (erreur) {
        Admin.statut(statutEl, `Refusé par Grist, rien n'a changé : ${erreur.message || erreur}`, "erreur");
        e.target.disabled = false;
      }
    };
    const restaurer = (sauvegarde) => async (e) => {
      if (!sauvegarde) return;
      e.target.disabled = true;
      try {
        await Donnees.ecrire(A.actionsRestauration(etat.acl, sauvegarde));
        await Admin.recharger();
        await afficher(Admin.etat, zone);
        Admin.statut(zone.querySelector("#statut-acces"), "Règles restaurées.", "ok");
      } catch (erreur) {
        Admin.statut(statutEl, `Restauration refusée : ${erreur.message || erreur}`, "erreur");
        e.target.disabled = false;
      }
    };
    zone.querySelector("#btn-restaurer").onclick = restaurer(etat.sauvegarde);
    const boutonOrigine = zone.querySelector("#btn-restaurer-origine");
    if (boutonOrigine) boutonOrigine.onclick = restaurer(etat.origine);
  }
  const dateSauvegarde = (sauvegarde) =>
    sauvegarde && sauvegarde.date ? ` du ${esc(new Date(sauvegarde.date).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }))}` : "";

  window.OngletAcces = { afficher, appliquer, reappliquerSiBesoin, etatRegles };
  Admin.onglet("acces", { afficher });
})();
