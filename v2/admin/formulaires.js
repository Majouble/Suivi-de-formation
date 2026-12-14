/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Formulaires »
   ---------------------------------------------------------------------
   Formulaires de recrutement et d'enquête, rangés dans la table Formulaires (une ligne par formulaire : Nom, Genre,
   Table des réponses, Brouillon et version publiée en JSON { questions: […] }). Les questions se modifient ici, sans
   toucher au code (elles étaient écrites en dur, et recopiées, dans plusieurs widgets de la v1).
   Publier : la colonne de chaque question est créée dans la table des réponses si elle manque (jamais renommée ni
   supprimée), le brouillon devient la version publiée, la copie du schéma lue par les pages publiques est rafraîchie
   et les règles d'accès sont réappliquées si elles ne correspondent plus (règle de colonnes des camarades).
   Chaque stage peut choisir son formulaire (colonnes Formulaire_recrutement / Formulaire_enquete du stage) ; à défaut,
   le premier formulaire publié du genre est utilisé. Le personnel choisit ensuite, stage par stage, les questions
   masquées ou facultatives (gestion des stages, comme en v1).
   Moins riche que le constructeur de PRISME (parties, sous-tables, aperçu, mode test) : décision de la nuit du
   30/11, voir le récapitulatif.
   Utilise : Admin, Socle, FormulairesDefaut, OngletAcces, Donnees.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  const TYPES = Object.keys(FormulairesDefaut.TYPES);
  let courant = null; // id du formulaire ouvert
  let brouillon = null; // { questions }

  const json = (t, d) => {
    try {
      return t ? JSON.parse(t) : d;
    } catch (_) {
      return d;
    }
  };
  const identifiant = (texte) =>
    String(texte || "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^(\d)/, "Q_$1")
      .slice(0, 50) || "Question";

  async function creerDefauts(m, genre) {
    const questions = genre === "Enquête" ? FormulairesDefaut.enquete : FormulairesDefaut.recrutement;
    const contenu = JSON.stringify({ questions });
    const maintenant = Date.now() / 1000;
    await m.ecrire([
      m.ajouter("formulaires", {
        Nom: genre === "Enquête" ? "Enquête de satisfaction (par défaut)" : "Recrutement (par défaut)",
        Genre: genre,
        Table: genre === "Enquête" ? m.noms.enquete : m.noms.candidats,
        Brouillon: contenu,
        Publie: contenu,
        Publie_le: maintenant,
        Modifie_le: maintenant,
      }),
    ]);
  }

  // Colonnes à créer dans la table des réponses pour publier (mêmes règles que le plan d'installation)
  function colonnesManquantes(m, formulaire, questions) {
    const table = m.meta[formulaire.Table];
    if (!table) return { erreur: `table ${formulaire.Table} absente` };
    return { manquantes: Socle.colonnesQuestions(questions).filter((c) => !table.colonnes[c.col]) };
  }

  function ligneQuestion(q, i, genre, ids) {
    const sel = (valeur, options) => options.map((o) => `<option ${o === valeur ? "selected" : ""}>${esc(o)}</option>`).join("");
    const condition = q.dependsOn ? `${q.dependsOn.question}=${q.dependsOn.equals}` : "";
    return `<tr data-i="${i}">
      ${genre === "Recrutement" ? `<td><input type="text" data-champ="categorie" value="${esc(q.categorie || "")}" aria-label="Catégorie" style="width:140px"></td>` : ""}
      <td><input type="text" data-champ="libelle" value="${esc(q.libelle || "")}" aria-label="Libellé" style="width:100%;min-width:220px"></td>
      <td><select data-champ="type" aria-label="Type">${sel(q.type || "Texte", TYPES)}</select></td>
      <td><input type="text" data-champ="optionsChoix" value="${esc(q.optionsChoix || "")}" aria-label="Choix séparés par ;" placeholder="a;b;c" ${q.type === "Choix" ? "" : "disabled"} style="width:150px"></td>
      <td>${q.type === "EtablissementUAI" ? `<code>${esc(q.colonneCibleNom || "")}</code><br><code>${esc(q.colonneCibleUai || "")}</code>` : q.type === "Lien" ? "—" : `<input type="text" data-champ="colonneCible" value="${esc(q.colonneCible || "")}" aria-label="Colonne" style="width:150px">`}</td>
      <td style="text-align:center"><input type="checkbox" data-champ="obligatoireParDefaut" ${q.obligatoireParDefaut || q.obligatoireFixe ? "checked" : ""} ${q.obligatoireFixe ? "disabled" : ""} aria-label="Obligatoire par défaut"></td>
      ${genre === "Recrutement" ? `<td style="text-align:center"><input type="checkbox" data-champ="temporaire" ${q.temporaire ? "checked" : ""} ${q.type === "Lien" ? "disabled" : ""} aria-label="Effacée après le stage"></td>` : ""}
      <td><input type="text" data-champ="condition" value="${esc(condition)}" placeholder="question=valeur" aria-label="Condition d'affichage" style="width:130px" list="ids-questions"></td>
      <td style="white-space:nowrap"><button class="secondaire" data-action="monter" title="Monter" aria-label="Monter">↑</button> <button class="secondaire" data-action="descendre" title="Descendre" aria-label="Descendre">↓</button> <button class="danger" data-action="supprimer" title="Retirer" aria-label="Retirer">✕</button></td></tr>`;
  }

  function lireEditeur(zone) {
    zone.querySelectorAll("tr[data-i]").forEach((tr) => {
      const q = brouillon.questions[Number(tr.dataset.i)];
      tr.querySelectorAll("[data-champ]").forEach((el) => {
        const champ = el.dataset.champ;
        if (champ === "obligatoireParDefaut") q.obligatoireParDefaut = el.checked;
        else if (champ === "temporaire") q.temporaire = el.checked;
        else if (champ === "condition") {
          const [question, ...reste] = el.value.split("=");
          if (question && question.trim() && reste.length) q.dependsOn = { question: question.trim(), equals: reste.join("=").trim() };
          else delete q.dependsOn;
        } else if (champ === "colonneCible") q.colonneCible = el.value.trim() ? identifiant(el.value) : "";
        else q[champ] = el.value;
      });
    });
    brouillon.questions.forEach((q, i) => (q.ordre = (i + 1) * 10));
  }

  async function afficher(etat, zone) {
    const m = etat.m;
    if (!m.table("formulaires")) {
      zone.innerHTML = `<div class="bandeau attention">La table Formulaires n'existe pas encore : lancer l'installation (onglet Installation).</div>`;
      return;
    }
    const liste = await m.lire("formulaires");
    const genres = ["Recrutement", "Enquête"];
    const manquants = genres.filter((g) => !liste.some((f) => f.Genre === g));
    if (courant && !liste.some((f) => f.id === courant)) courant = null;
    const formulaire = liste.find((f) => f.id === courant);
    zone.innerHTML = `<section class="carte"><h2>Formulaires</h2>
      <p class="aide">Un stage utilise le formulaire choisi dans sa fiche ; à défaut, le premier formulaire publié du genre. Les pages publiques ne voient que la version publiée.</p>
      ${manquants.length ? `<div class="bandeau">Aucun formulaire ${manquants.map((g) => `« ${g} »`).join(" ni ")} : les pages publiques utilisent les questions par défaut de la v1. <button class="secondaire" id="btn-defauts">Créer ${manquants.length > 1 ? "les formulaires" : "le formulaire"} par défaut</button></div>` : ""}
      <table class="liste"><thead><tr><th>Formulaire</th><th>Genre</th><th>Table des réponses</th><th>Publié le</th><th></th></tr></thead><tbody>${liste
        .map((f) => {
          const pub = json(f.Publie, null),
            br = json(f.Brouillon, null);
          const modifie = JSON.stringify(pub) !== JSON.stringify(br);
          return `<tr><td><strong>${esc(f.Nom || "(sans nom)")}</strong> ${pub ? "" : `<span class="badge attention">jamais publié</span>`} ${modifie && pub ? `<span class="badge attention">modifications non publiées</span>` : ""}</td><td>${esc(f.Genre || "")}</td><td>${esc(f.Table || "")}</td><td>${f.Publie_le ? esc(Outils.dates.dateHeure(f.Publie_le)) : "—"}</td>
            <td><button class="secondaire" data-ouvrir="${f.id}">Modifier</button> <button class="secondaire" data-dupliquer="${f.id}">Dupliquer</button></td></tr>`;
        })
        .join("")}</tbody></table></section>
      <section class="carte" id="editeur" ${formulaire ? "" : "hidden"}></section>`;
    const bDefauts = zone.querySelector("#btn-defauts");
    if (bDefauts)
      bDefauts.onclick = async () => {
        for (const g of manquants) await creerDefauts(m, g);
        await Admin.recharger();
        await afficher(Admin.etat, zone);
      };
    zone.querySelectorAll("[data-ouvrir]").forEach(
      (b) =>
        (b.onclick = async () => {
          courant = Number(b.dataset.ouvrir);
          brouillon = null;
          await afficher(Admin.etat, zone);
          zone.querySelector("#editeur").scrollIntoView({ block: "start" });
        }),
    );
    zone.querySelectorAll("[data-dupliquer]").forEach(
      (b) =>
        (b.onclick = async () => {
          const f = liste.find((x) => x.id === Number(b.dataset.dupliquer));
          const res = await m.ecrire([m.ajouter("formulaires", { Nom: `${f.Nom} (copie)`, Genre: f.Genre, Table: f.Table, Brouillon: f.Brouillon || f.Publie, Modifie_le: Date.now() / 1000 })]);
          courant = res[0];
          brouillon = null;
          await Admin.recharger();
          await afficher(Admin.etat, zone);
        }),
    );
    if (formulaire) afficherEditeur(m, formulaire, zone.querySelector("#editeur"), zone);
  }

  function afficherEditeur(m, formulaire, editeur, zone) {
    const genre = formulaire.Genre === "Enquête" ? "Enquête" : "Recrutement";
    if (!brouillon) {
      brouillon = json(formulaire.Brouillon, null) || json(formulaire.Publie, null) || { questions: [] };
      if (genre === "Recrutement") brouillon.questions = FormulairesDefaut.completer(brouillon.questions);
    }
    const ids = brouillon.questions.map((q) => q.id);
    editeur.innerHTML = `<h2>${esc(formulaire.Nom)}</h2>
      <label class="champ"><span>Nom du formulaire</span><input type="text" id="f-nom" value="${esc(formulaire.Nom || "")}" style="width:100%"></label>
      <p class="aide">Nom, prénom et adresse de messagerie sont toujours demandés (recrutement) ; les questions ci-dessous s'ajoutent. « Condition » : la question n'apparaît que si une autre question a une valeur donnée (identifiant de la question = valeur, ex. <code>transport=Train</code>). La colonne est créée dans la table ${esc(formulaire.Table)} à la publication si elle manque.</p>
      <datalist id="ids-questions">${ids.map((id) => `<option value="${esc(id)}=">`).join("")}</datalist>
      <div style="overflow:auto"><table class="liste" id="table-questions"><thead><tr>${genre === "Recrutement" ? "<th>Catégorie</th>" : ""}<th>Libellé</th><th>Type</th><th>Choix</th><th>Colonne</th><th>Oblig.</th>${genre === "Recrutement" ? `<th title="Réponse utile au seul déroulement du stage, effacée après sa clôture (onglet Clôture de la gestion des stages)">Effacée après le stage</th>` : ""}<th>Condition</th><th></th></tr></thead>
      <tbody>${brouillon.questions.map((q, i) => ligneQuestion(q, i, genre, ids)).join("")}</tbody></table></div>
      <div class="boutons"><button class="secondaire" id="btn-ajouter-q">+ Ajouter une question</button></div>
      <div class="boutons"><button class="secondaire" id="btn-brouillon">Enregistrer le brouillon</button><button class="primaire" id="btn-publier">Publier</button><span class="statut" id="statut-f" role="status"></span></div>
      <div id="publication"></div>`;
    const statut = editeur.querySelector("#statut-f");
    const redessiner = () => afficherEditeur(m, formulaire, editeur, zone);
    editeur.querySelectorAll("tr[data-i] select[data-champ=type]").forEach(
      (s) =>
        (s.onchange = () => {
          lireEditeur(editeur);
          redessiner();
        }),
    );
    editeur.querySelectorAll("[data-action]").forEach(
      (b) =>
        (b.onclick = () => {
          lireEditeur(editeur);
          const i = Number(b.closest("tr").dataset.i),
            q = brouillon.questions;
          if (b.dataset.action === "supprimer") q.splice(i, 1);
          else {
            const j = b.dataset.action === "monter" ? i - 1 : i + 1;
            if (j >= 0 && j < q.length) [q[i], q[j]] = [q[j], q[i]];
          }
          redessiner();
        }),
    );
    editeur.querySelector("#btn-ajouter-q").onclick = () => {
      lireEditeur(editeur);
      let n = brouillon.questions.length + 1;
      while (brouillon.questions.some((q) => q.id === `q${n}`)) n++;
      brouillon.questions.push({ id: `q${n}`, categorie: genre === "Recrutement" ? (brouillon.questions[brouillon.questions.length - 1] || {}).categorie || "Autres" : undefined, libelle: "Nouvelle question", type: genre === "Enquête" ? "Note5" : "Texte", colonneCible: `Question_${n}`, obligatoireParDefaut: false });
      redessiner();
    };
    async function enregistrer() {
      lireEditeur(editeur);
      await m.ecrire([m.modifier("formulaires", formulaire.id, { Nom: editeur.querySelector("#f-nom").value.trim() || formulaire.Nom, Brouillon: JSON.stringify(brouillon), Modifie_le: Date.now() / 1000 })]);
    }
    editeur.querySelector("#btn-brouillon").onclick = async () => {
      try {
        await enregistrer();
        Admin.statut(statut, "Brouillon enregistré (non visible des pages publiques).", "ok");
      } catch (e) {
        Admin.statut(statut, e.message, "erreur");
      }
    };
    editeur.querySelector("#btn-publier").onclick = async (e) => {
      e.target.disabled = true;
      try {
        await enregistrer();
        const vides = brouillon.questions.filter((q) => (q.type === "EtablissementUAI" ? !(q.colonneCibleNom && q.colonneCibleUai) : q.type !== "Lien" && !q.colonneCible));
        if (vides.length) throw new Error(`question sans colonne : ${vides.map((q) => q.libelle).join(", ")}`);
        // structure relue juste avant : avec celle de l'ouverture de l'éditeur, une seconde publication recréait les
        // colonnes créées par la première (Grist les renomme alors Question_12… au lieu de refuser)
        const actuel = (await Admin.recharger()).m;
        const { manquantes, erreur } = colonnesManquantes(actuel, formulaire, brouillon.questions);
        if (erreur) throw new Error(erreur);
        const actions = manquantes.map((c) => ["AddColumn", formulaire.Table, c.col, c.info]);
        actions.push(actuel.modifier("formulaires", formulaire.id, { Publie: JSON.stringify(brouillon), Publie_le: Date.now() / 1000 }));
        await Donnees.ecrire(actions);
        const neuf = await Admin.recharger();
        if (Socle.majCopiesStructure) await Socle.majCopiesStructure(neuf.m.noms, neuf.m.meta);
        const regles = window.OngletAcces ? await OngletAcces.reappliquerSiBesoin() : {};
        editeur.querySelector("#publication").innerHTML = `<div class="bandeau ok">Publié.${manquantes.length ? ` Colonne(s) créée(s) dans ${esc(formulaire.Table)} : ${manquantes.map((c) => esc(c.col)).join(", ")}.` : ""}${regles.reappliquees ? " Règles d'accès réappliquées." : ""}${regles.erreur ? ` Règles d'accès à réappliquer à la main (onglet Accès) : ${esc(regles.erreur)}` : ""}</div>`;
        Admin.statut(statut, "", "");
      } catch (err) {
        Admin.statut(statut, err.message || String(err), "erreur");
      }
      e.target.disabled = false;
    };
  }

  Admin.onglet("formulaires", { afficher });
})();
