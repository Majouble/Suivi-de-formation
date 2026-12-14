/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Configuration »
   ---------------------------------------------------------------------
   Réglages généraux (validité des liens, lien de décharge), niveaux de formation (codes, prérequis, seuil de présence)
   et sauvegarde / reprise de la configuration.
   Export (repris de PRISME, admin/configuration.js, en plus simple) : un fichier JSON avec les clés de Config (sauf
   les copies techniques, la sauvegarde des règles et les numéros de pages) et les formulaires. Ce qui est propre au
   document d'origine n'est jamais repris : adresse du document et noms des tables (réglages généraux), numéros de
   pages, copies de la structure ; l'association des colonnes est proposée décochée. Import : analyse, puis application
   des éléments cochés ; rien n'est supprimé. Ne sont repris ni les stages, ni les personnes, ni les règles d'accès.
   Utilise : Admin, Socle (ecrireConfig, lireConfig, actionConfig, planInstallation, appliquer), Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  const FORMAT = "suivi-fpgc-configuration";
  // clés propres au document : ni exportées, ni reprises d'un fichier
  const CLES_EXCLUES = new Set(["schema", "schema_personnel", "acces", "pages"]);
  // réglages généraux propres au document (adresse, noms de ses tables) : gardés tels quels à l'import
  const GENERAL_LOCAL = ["urlDocument", "tables"];
  // clés reprises seulement si on les coche (elles décrivent les colonnes du document d'origine)
  const CLES_A_VERIFIER = new Set(["roles"]);
  const sansLocal = (general) => Object.fromEntries(Object.entries(general || {}).filter(([k]) => !GENERAL_LOCAL.includes(k)));

  async function exporter(m) {
    const config = await Socle.lireConfig();
    const cles = Object.fromEntries(
      Object.entries((config && config.valeurs) || {})
        .filter(([k]) => !CLES_EXCLUES.has(k))
        .map(([k, v]) => [k, k === "general" ? sansLocal(v) : v]),
    );
    const formulaires = (await m.lireSiPresente("formulaires")).map(({ id, Nom, Genre, Table, Brouillon, Publie }) => ({ id, Nom, Genre, Table, Brouillon, Publie }));
    return { format: FORMAT, version: Socle.VERSION, date: new Date().toISOString(), cles, formulaires };
  }

  async function afficher(etat, zone) {
    const m = etat.m,
      g = m.general;
    zone.innerHTML = `<section class="carte"><h2>Réglages généraux</h2>
      <label class="champ"><span>Validité des liens d'enquête et des liens personnels après la fin du stage (jours)</span>
        <input type="number" id="cfg-jours" min="0" max="365" value="${esc(g.joursLienApresStage)}"></label>
      <label class="champ"><span>Adresse du document (sert aux liens affichés par les pages publiques, ex. lien personnel après une inscription)</span>
        <input type="text" id="cfg-url" style="width:100%" placeholder="https://grist.numerique.gouv.fr/o/…/doc/…" value="${esc(g.urlDocument || "")}"></label>
      <label class="champ"><span>Lien du modèle de décharge (droit à l'image…)</span>
        <input type="text" id="cfg-decharge" style="width:100%" value="${esc(g.lienDecharge || "")}"></label>
      <p class="aide">Le lien de recrutement d'un stage reste ouvert jusqu'à la date choisie dans le stage (« Recrutement ouvert jusqu'au »), à défaut jusqu'au début du stage.</p>
      <div class="boutons"><button class="primaire" id="btn-cfg">Enregistrer</button><span class="statut" id="statut-cfg" role="status"></span></div></section>
      ${await carteFormation(m)}
      <section class="carte"><h2>Sauvegarder ou reprendre une configuration</h2>
      <p class="aide">Fichier JSON : réglages (tableau de bord, réglages généraux…) et formulaires. Utile pour transmettre une configuration d'un document à un autre. Les stages, les personnes et les règles d'accès ne sont pas repris.</p>
      <div class="boutons"><button class="secondaire" id="btn-export">Télécharger la configuration</button>
      <label class="bouton secondaire" style="border:1px solid var(--accent);padding:7px 14px;cursor:pointer;color:var(--accent)">Reprendre un fichier…<input type="file" id="fichier-import" accept=".json,application/json" hidden></label>
      <span class="statut" id="statut-export" role="status"></span></div>
      <div id="analyse-import"></div></section>`;
    zone.querySelector("#btn-cfg").onclick = async () => {
      // champ vide : durée par défaut (30 jours) ; 0 est un choix (lien coupé le dernier jour du stage)
      const saisie = zone.querySelector("#cfg-jours").value.trim(),
        jours = saisie === "" ? Socle.DEFAUTS_GENERAL.joursLienApresStage : Number(saisie);
      if (!Number.isInteger(jours) || jours < 0 || jours > 365) {
        Admin.statut(zone.querySelector("#statut-cfg"), "Validité des liens : un nombre entier de jours, de 0 à 365.", "erreur");
        return;
      }
      try {
        await Socle.ecrireConfig("general", { ...g, joursLienApresStage: jours, lienDecharge: zone.querySelector("#cfg-decharge").value.trim(), urlDocument: zone.querySelector("#cfg-url").value.trim() });
        const formules = await majFormules();
        Admin.statut(zone.querySelector("#statut-cfg"), `Enregistré.${formules ? " Formules de validité des liens mises à jour." : ""}`, "ok");
      } catch (e) {
        Admin.statut(zone.querySelector("#statut-cfg"), e.message, "erreur");
      }
    };
    zone.querySelector("#btn-formation").onclick = () => enregistrerFormation(zone);
    zone.querySelector("#btn-export").onclick = async () => {
      const contenu = JSON.stringify(await exporter(m), null, 2);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([contenu], { type: "application/json" }));
      a.download = `suivi-fpgc-configuration-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      Admin.statut(zone.querySelector("#statut-export"), "Fichier téléchargé.", "ok");
    };
    zone.querySelector("#fichier-import").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      let donnees;
      try {
        donnees = JSON.parse(await f.text());
        if (donnees.format !== FORMAT) throw new Error("ce fichier n'est pas une configuration du Suivi FPGC");
      } catch (err) {
        Admin.statut(zone.querySelector("#statut-export"), `Fichier illisible : ${err.message}`, "erreur");
        return;
      }
      const config = await Socle.lireConfig();
      const existants = await m.lireSiPresente("formulaires");
      const actuelle = (cle) => (config && config.valeurs[cle]) || null;
      // réglages généraux : ceux du fichier, sauf l'adresse et les noms des tables de ce document
      const valeurReprise = (cle, valeur) => (cle === "general" ? { ...valeur, ...Object.fromEntries(GENERAL_LOCAL.filter((k) => actuelle("general") && k in actuelle("general")).map((k) => [k, actuelle("general")[k]])) } : valeur);
      const elements = [
        ...Object.entries(donnees.cles || {})
          .filter(([cle]) => !CLES_EXCLUES.has(cle))
          .map(([cle, brute]) => {
            const valeur = valeurReprise(cle, cle === "general" ? sansLocal(brute) : brute);
            return {
              type: "cle",
              cle,
              valeur,
              aVerifier: CLES_A_VERIFIER.has(cle),
              etat: !config || !(cle in config.valeurs) ? "créé" : JSON.stringify(config.valeurs[cle]) === JSON.stringify(valeur) ? "identique" : "remplacé",
            };
          }),
        ...(donnees.formulaires || []).map((f) => {
          const meme = existants.find((x) => x.Nom === f.Nom);
          return { type: "formulaire", f, id: meme && meme.id, etat: !meme ? "créé" : meme.Publie === f.Publie && meme.Brouillon === f.Brouillon ? "identique" : "remplacé" };
        }),
      ];
      const zoneAnalyse = zone.querySelector("#analyse-import");
      zoneAnalyse.innerHTML = `<h3>Contenu du fichier (${esc(donnees.date || "")})</h3><ul class="etapes">${elements
        .map(
          (el, i) =>
            `<li class="ligne-etape"><input type="checkbox" id="imp-${i}" data-i="${i}" ${el.etat !== "identique" && !el.aVerifier ? "checked" : ""}><label for="imp-${i}">${el.type === "cle" ? `Réglage « ${esc(el.cle)} »` : `Formulaire « ${esc(el.f.Nom)} »`} — <span class="badge ${el.etat === "identique" ? "ok" : "attention"}">${el.etat}</span>${el.aVerifier ? `<div class="detail">Association des colonnes du document d'origine : à ne reprendre que si ce document a les mêmes colonnes.</div>` : ""}${el.cle === "general" ? `<div class="detail">L'adresse de ce document et les noms de ses tables sont gardés.</div>` : ""}</label></li>`,
        )
        .join("")}</ul><div class="boutons"><button class="primaire" id="btn-import">Appliquer la sélection</button><span class="statut" id="statut-import"></span></div>`;
      zoneAnalyse.querySelector("#btn-import").onclick = async () => {
        const choisis = [...zoneAnalyse.querySelectorAll("input:checked")].map((c) => elements[Number(c.dataset.i)]);
        try {
          const cfg = await Socle.lireConfig();
          if (!cfg) throw new Error("table Config absente : lancer d'abord l'installation");
          const actions = [];
          for (const el of choisis) {
            if (el.type === "cle") actions.push(Socle.actionConfig(cfg, el.cle, el.valeur));
            else if (m.table("formulaires")) {
              const champs = { Nom: el.f.Nom, Genre: el.f.Genre, Table: el.f.Table, Brouillon: el.f.Brouillon, Publie: el.f.Publie, Modifie_le: Date.now() / 1000 };
              actions.push(el.id ? m.modifier("formulaires", el.id, champs) : m.ajouter("formulaires", champs));
            }
          }
          await m.ecrire(actions);
          // durée de validité ou noms changés : formules du socle mises à jour
          const formules = choisis.some((el) => ["general", "roles", "formation"].includes(el.cle)) ? await majFormules() : 0;
          await Admin.recharger();
          Admin.statut(zoneAnalyse.querySelector("#statut-import"), `${choisis.length} élément(s) repris.${formules ? " Formules du socle mises à jour." : ""}`, "ok");
        } catch (err) {
          Admin.statut(zoneAnalyse.querySelector("#statut-import"), err.message, "erreur");
        }
      };
    };
  }

  /* ---------- Niveaux de formation (Config › formation) ----------
     Niveaux du référentiel (lignes « Niveau du stage »), puis ceux des réglages qui n'y figurent pas. Le code fait la
     référence des stages ; le prérequis est vérifié par la colonne Eligibilite (formule mise à jour à l'enregistrement). */
  async function carteFormation(m) {
    const f = m.formation;
    const duReferentiel = (await m.lireSiPresente("reference")).map((r) => r.Niveau_du_stage).filter(Boolean);
    const niveaux = [...new Set([...duReferentiel, ...Object.keys(f.niveaux)])];
    const ligne = (n) => {
      const v = f.niveaux[n] || {};
      const choix = ["", ...niveaux.filter((x) => x !== n)].map((x) => `<option value="${esc(x)}" ${x === (v.prerequis || "") ? "selected" : ""}>${x ? esc(x) : "aucun"}</option>`).join("");
      return `<tr data-niveau="${esc(n)}"><td><strong>${esc(n)}</strong>${duReferentiel.includes(n) ? "" : ` <span class="badge attention">absent du référentiel</span>`}</td>
        <td><input type="text" class="niv-code" maxlength="2" style="width:4em" value="${esc(v.code || "")}" aria-label="Code de ${esc(n)}"></td>
        <td><select class="niv-prerequis" aria-label="Prérequis de ${esc(n)}">${choix}</select></td></tr>`;
    };
    return `<section class="carte"><h2>Niveaux de formation</h2>
      <p class="aide">Le code (deux chiffres) entre dans la référence de chaque stage créé. Le prérequis est vérifié pour chaque candidature par la colonne « Éligibilité », calculée par Grist sur tout l'historique de la personne (annuaire et stages précédents, toutes académies) : le personnel d'une académie n'en voit que le verdict. Pour ajouter un niveau, ajoutez-le d'abord au référentiel.</p>
      <table class="liste"><thead><tr><th>Niveau</th><th>Code</th><th>Prérequis</th></tr></thead><tbody>${niveaux.map(ligne).join("")}</tbody></table>
      <label class="champ"><span>Présence minimale pour proposer le statut « Formé » (%)</span>
        <input type="number" id="cfg-seuil" min="1" max="100" value="${esc(f.seuilAssiduite)}"></label>
      <div class="boutons"><button class="primaire" id="btn-formation">Enregistrer</button><span class="statut" id="statut-formation" role="status"></span></div></section>`;
  }
  async function enregistrerFormation(zone) {
    const statut = zone.querySelector("#statut-formation");
    const niveaux = {};
    for (const tr of zone.querySelectorAll("tr[data-niveau]"))
      niveaux[tr.dataset.niveau] = { code: tr.querySelector(".niv-code").value.trim(), prerequis: tr.querySelector(".niv-prerequis").value };
    const codes = Object.values(niveaux).map((v) => v.code).filter(Boolean);
    const seuil = Number(zone.querySelector("#cfg-seuil").value);
    const erreur = codes.some((c) => !/^\d{2}$/.test(c))
      ? "un code s'écrit avec deux chiffres (ex. 10)."
      : new Set(codes).size !== codes.length
        ? "deux niveaux ont le même code."
        : !(seuil >= 1 && seuil <= 100)
          ? "la présence minimale est un pourcentage de 1 à 100."
          : "";
    if (erreur) return Admin.statut(statut, `Niveaux de formation : ${erreur}`, "erreur");
    try {
      await Socle.ecrireConfig("formation", { niveaux, seuilAssiduite: seuil });
      const formules = await majFormules();
      Admin.statut(statut, `Enregistré.${formules ? " Formule d'éligibilité mise à jour." : ""}`, "ok");
    } catch (e) {
      Admin.statut(statut, e.message, "erreur");
    }
  }

  // Formules du socle dépassées après un changement de réglage (durée de validité des liens) : mises à jour par le plan
  // d'installation ; renvoie le nombre d'étapes appliquées
  async function majFormules() {
    const neuf = await Admin.recharger();
    const formules = Socle.planInstallation({ meta: neuf.meta, config: neuf.config }).etapes.filter((e) => e.id.startsWith("formules-"));
    if (formules.length) await Socle.appliquer(formules);
    await Admin.recharger();
    return formules.length;
  }

  Admin.onglet("configuration", { afficher });
})();
