/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Configuration »
   ---------------------------------------------------------------------
   Réglages généraux (validité des liens, lien de décharge) et sauvegarde / reprise de la configuration.
   Export (repris de PRISME, admin/configuration.js, en plus simple) : un fichier JSON avec les clés de Config (sauf
   les copies techniques et la sauvegarde des règles) et les formulaires. Import : analyse, puis application des
   éléments cochés ; rien n'est supprimé. Ne sont repris ni les stages, ni les personnes, ni les règles d'accès.
   Utilise : Admin, Socle (ecrireConfig, lireConfig, actionConfig, planInstallation, appliquer), Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  const FORMAT = "suivi-fpgc-configuration";
  const CLES_EXCLUES = new Set(["schema", "acces", "pages"]);

  async function exporter(m) {
    const config = await Socle.lireConfig();
    const cles = Object.fromEntries(Object.entries((config && config.valeurs) || {}).filter(([k]) => !CLES_EXCLUES.has(k)));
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
      <section class="carte"><h2>Sauvegarder ou reprendre une configuration</h2>
      <p class="aide">Fichier JSON : réglages (tableau de bord, réglages généraux…) et formulaires. Utile pour transmettre une configuration d'un document à un autre. Les stages, les personnes et les règles d'accès ne sont pas repris.</p>
      <div class="boutons"><button class="secondaire" id="btn-export">Télécharger la configuration</button>
      <label class="bouton secondaire" style="border:1px solid var(--accent);padding:7px 14px;cursor:pointer;color:var(--accent)">Reprendre un fichier…<input type="file" id="fichier-import" accept=".json,application/json" hidden></label>
      <span class="statut" id="statut-export" role="status"></span></div>
      <div id="analyse-import"></div></section>`;
    zone.querySelector("#btn-cfg").onclick = async () => {
      const jours = Math.max(0, parseInt(zone.querySelector("#cfg-jours").value, 10) || 0);
      try {
        await Socle.ecrireConfig("general", { ...g, joursLienApresStage: jours, lienDecharge: zone.querySelector("#cfg-decharge").value.trim(), urlDocument: zone.querySelector("#cfg-url").value.trim() });
        // la durée entre dans les formules de validité : mise à jour par le plan d'installation
        const neuf = await Admin.recharger();
        const formules = Socle.planInstallation({ meta: neuf.meta, config: neuf.config }).etapes.filter((e) => e.id.startsWith("formules-"));
        if (formules.length) await Socle.appliquer(formules);
        await Admin.recharger();
        Admin.statut(zone.querySelector("#statut-cfg"), `Enregistré.${formules.length ? " Formules de validité des liens mises à jour." : ""}`, "ok");
      } catch (e) {
        Admin.statut(zone.querySelector("#statut-cfg"), e.message, "erreur");
      }
    };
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
      const elements = [
        ...Object.entries(donnees.cles || {}).map(([cle, valeur]) => ({
          type: "cle",
          cle,
          valeur,
          etat: !config || !(cle in config.valeurs) ? "créé" : JSON.stringify(config.valeurs[cle]) === JSON.stringify(valeur) ? "identique" : "remplacé",
        })),
        ...(donnees.formulaires || []).map((f) => {
          const meme = existants.find((x) => x.Nom === f.Nom);
          return { type: "formulaire", f, id: meme && meme.id, etat: !meme ? "créé" : meme.Publie === f.Publie && meme.Brouillon === f.Brouillon ? "identique" : "remplacé" };
        }),
      ];
      const zoneAnalyse = zone.querySelector("#analyse-import");
      zoneAnalyse.innerHTML = `<h3>Contenu du fichier (${esc(donnees.date || "")})</h3><ul class="etapes">${elements
        .map(
          (el, i) =>
            `<li class="ligne-etape"><input type="checkbox" id="imp-${i}" data-i="${i}" ${el.etat !== "identique" ? "checked" : ""}><label for="imp-${i}">${el.type === "cle" ? `Réglage « ${esc(el.cle)} »` : `Formulaire « ${esc(el.f.Nom)} »`} — <span class="badge ${el.etat === "identique" ? "ok" : "attention"}">${el.etat}</span></label></li>`,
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
          await Admin.recharger();
          Admin.statut(zoneAnalyse.querySelector("#statut-import"), `${choisis.length} élément(s) repris.`, "ok");
        } catch (err) {
          Admin.statut(zoneAnalyse.querySelector("#statut-import"), err.message, "erreur");
        }
      };
    };
  }

  Admin.onglet("configuration", { afficher });
})();
