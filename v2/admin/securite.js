/* =====================================================================
   Suivi FPGC v2 — administration, onglet « Sécurité » (revue du 13/12, 2.0.0-alpha.2)
   ---------------------------------------------------------------------
   Fiche imprimable pour le RSSI : comment le document est protégé (règles d'accès de Grist, jamais le widget), ce que
   permet chaque lien à clé, durée des liens, état des règles, liens ouverts à cette heure et points à corriger :
   clés en double ou trop courtes, lien de recrutement sans échéance, lien personnel prolongé de plus d'un an.
   Rien n'est modifié ici : les corrections se font dans les onglets Accès et dans la gestion des stages.
   Définit : (onglet « securite » de l'administration).
   Utilise : Admin (modèle lu : lireSiPresente, general), OngletAcces (etatRegles), Socle (joursApresStage, VERSION),
     Outils.esc.
   ===================================================================== */
(function () {
  "use strict";
  const { esc } = Outils;
  const JOUR = 86400;
  // une clé UUID v4 compte 36 caractères (122 bits aléatoires) ; en dessous de 16, elle se devine
  const LONGUEUR_MINIMALE_CLE = 16;
  const doublons = (valeurs) => {
    const vus = new Map();
    for (const v of valeurs.filter(Boolean)) vus.set(v, (vus.get(v) || 0) + 1);
    return [...vus.values()].filter((n) => n > 1).length;
  };

  // Constats chiffrés sur les liens (lus avec les droits du propriétaire : toutes les lignes)
  function constats(stages, candidats, jours) {
    const maintenant = Date.now() / 1000;
    const nom = (s) => s.Intitule || s.Reference_de_stage || `stage ${s.id}`;
    const points = [];
    const ajouter = (niveau, texte) => points.push({ niveau, texte });
    const cles = [...stages.flatMap((s) => [s.UUID, s.Satisfaction_UUID]), ...candidats.map((c) => c.UUID_personnel)].filter(Boolean);
    const courtes = cles.filter((c) => String(c).length < LONGUEUR_MINIMALE_CLE).length;
    if (courtes) ajouter("alerte", `${courtes} clé(s) de lien de moins de ${LONGUEUR_MINIMALE_CLE} caractères : faciles à deviner. Tirer une nouvelle clé (gestion des stages : « Nouvelle clé », ou « Lien perso › Régénérer »).`);
    const enDouble = doublons(stages.map((s) => s.UUID)) + doublons(stages.map((s) => s.Satisfaction_UUID)) + doublons(candidats.map((c) => c.UUID_personnel));
    if (enDouble) ajouter("alerte", `${enDouble} clé(s) partagée(s) par plusieurs lignes (stage copié avec ses clés ?) : un même lien ouvre alors plusieurs stages ou plusieurs espaces. Tirer une nouvelle clé pour chacune.`);
    const sansEcheance = stages.filter((s) => s.UUID && s.Recrutement_valide && !s.Recrutement_jusqu_au && !s.Date_de_debut_de_session);
    if (sansEcheance.length) ajouter("attention", `Lien de recrutement ouvert sans échéance (ni date de fin du recrutement, ni date de début) : ${sansEcheance.map(nom).join(", ")}.`);
    const prolonges = candidats.filter((c) => c.Lien_expire_le && c.Lien_expire_le > maintenant + 365 * JOUR);
    if (prolonges.length) ajouter("attention", `${prolonges.length} lien(s) personnel(s) prolongé(s) de plus d'un an (colonne « Lien personnel valable jusqu'au »).`);
    const sansCalcul = stages.some((s) => s.Recrutement_valide === undefined) || candidats.some((c) => c.Lien_valide === undefined);
    if (sansCalcul) ajouter("alerte", "Colonnes de validité des liens absentes : les liens n'expirent pas. Lancer l'installation (onglet Installation), puis réappliquer les règles.");
    if (!points.length) ajouter("ok", "Aucune anomalie relevée sur les clés et les échéances des liens.");
    return {
      points,
      recrutementOuverts: stages.filter((s) => s.Recrutement_valide).length,
      enqueteOuvertes: stages.filter((s) => s.Enquete_valide).length,
      personnelsValables: candidats.filter((c) => c.Lien_valide).length,
      personnelsAvecCle: candidats.filter((c) => c.UUID_personnel).length,
      jours,
    };
  }

  async function afficher(etat, zone) {
    const m = etat.m;
    zone.innerHTML = `<div class="bandeau">Lecture du document…</div>`;
    const [stages, candidats, regles] = await Promise.all([
      m.lireSiPresente("stages"),
      m.lireSiPresente("candidats"),
      window.OngletAcces ? OngletAcces.etatRegles().catch((e) => ({ erreur: e.message || String(e) })) : Promise.resolve(null),
    ]);
    const jours = Socle.joursApresStage(m.general);
    const c = constats(stages, candidats, jours);
    const etatRegles = !regles
      ? `<span class="badge attention">non vérifié</span>`
      : regles.erreur
        ? `<span class="badge alerte">illisibles : ${esc(regles.erreur)}</span>`
        : !regles.poseesParLeSocle
          ? `<span class="badge alerte">règles du socle pas encore posées (onglet Accès)</span>`
          : regles.aJour
            ? `<span class="badge ok">conformes à la configuration de référence</span>`
            : `<span class="badge attention">à réappliquer (onglet Accès)</span>`;
    zone.innerHTML = `
      <section class="carte"><h2>Sécurité du document — fiche pour le RSSI</h2>
        <p class="aide">Fiche établie le ${esc(new Date().toLocaleString("fr-FR", { timeZone: "Europe/Paris" }))}, version des widgets ${esc(Socle.VERSION)}. Les chiffres sont ceux du document à cette heure.</p>
        <div class="boutons"><button class="secondaire" id="btn-imprimer-securite">Imprimer ou enregistrer en PDF</button></div></section>
      <section class="carte"><h2>Principe</h2>
        <ul>
          <li>Le document est fermé par défaut : toute personne qui n'est pas propriétaire et qu'aucune règle ne désigne ne lit rien, ni les données ni la structure.</li>
          <li>La protection repose sur les règles d'accès de Grist, appliquées par le serveur à chaque lecture et à chaque écriture. Les pages (widgets) n'en ajoutent aucune : une personne qui contourne une page n'obtient rien de plus.</li>
          <li>Personnel : compte Grist dont l'adresse figure dans la table des utilisateurs (et actif). Chaque compte ne voit que son périmètre : tout (national), son académie, ou ses départements (DSDEN).</li>
          <li>Personnes extérieures : un lien à clé, sans compte. La clé est un identifiant aléatoire (UUID v4, 122 bits) placé dans l'adresse ; elle n'ouvre que les lignes qui la concernent et cesse de fonctionner à son échéance, calculée par Grist au moins toutes les heures. Une nouvelle clé révoque l'ancien lien.</li>
          <li>Aucun mot de passe ni aucune clé secrète dans les pages ; les pages ne font aucun envoi de mél.</li>
        </ul></section>
      <section class="carte"><h2>Ce que permet chaque lien</h2>
        <table class="liste"><thead><tr><th>Lien</th><th>Permet</th><th>Échéance</th></tr></thead><tbody>
          <tr><td>Recrutement (un par stage)</td><td>Lire l'intitulé et les dates du stage ; déposer une candidature, au statut d'attente seulement (ni statut retenu, ni sous-groupe, ni prolongation). Ne relit aucune candidature.</td><td>Date de fin du recrutement, à défaut début du stage ; fermé si le stage est clôturé ou annulé.</td></tr>
          <tr><td>Enquête (un par stage)</td><td>Lire le stage et son planning ; déposer une réponse anonyme et des notes de modules pour ce stage seulement. Ne relit aucune réponse.</td><td>Date choisie, à défaut fin du stage + ${esc(jours)} jour(s) ; fermé si le stage est annulé.</td></tr>
          <tr><td>Personnel (un par candidat)</td><td>Candidature sans décision : sa candidature et l'intitulé du stage. Candidature retenue : le stage, le planning, les formateurs, les nom et prénom des camarades de son sous-groupe, sa présence (qu'il coche).</td><td>Fin du stage + ${esc(jours)} jour(s), sauf prolongation ; fermé si la candidature n'est pas retenue ou si le stage est annulé.</td></tr>
        </tbody></table>
        <p class="aide">Une clé de lien n'est lisible que par les destinataires de ce lien : un candidat ne voit pas la clé de l'enquête, un répondant celle du recrutement.</p></section>
      <section class="carte"><h2>État à cette heure</h2>
        <ul>
          <li>Règles d'accès : ${etatRegles}</li>
          <li>Liens de recrutement ouverts : ${c.recrutementOuverts} sur ${stages.length} stage(s)</li>
          <li>Liens d'enquête ouverts : ${c.enqueteOuvertes}</li>
          <li>Liens personnels valables : ${c.personnelsValables} sur ${c.personnelsAvecCle} candidat(s) muni(s) d'une clé</li>
        </ul>
        <h3>Points relevés</h3>
        <ul class="verif">${c.points.map((p) => `<li class="${p.niveau}">${esc(p.texte)}</li>`).join("")}</ul></section>
      <section class="carte"><h2>Limites connues</h2>
        <ul>
          <li>Un lien transmis à un tiers lui donne les mêmes droits que son destinataire : pas d'authentification forte. Échéances courtes et « Nouvelle clé » en cas de doute.</li>
          <li>Un lien d'enquête ne garantit pas une seule réponse par personne (réponses anonymes).</li>
          <li>Le lien de recrutement est public par nature : n'importe qui peut déposer une candidature tant qu'il est ouvert.</li>
          <li>L'accès public du document doit être « Éditeur » pour que les liens puissent écrire : les règles le rendent inoffensif, à vérifier après chaque modification des règles.</li>
        </ul></section>
      <section class="carte"><h2>Vérifications à faire à la main</h2>
        <ul>
          <li>Dans Grist, « Voir en tant que… » un compte académique, un compte départemental et un compte sans profil.</li>
          <li>Ouvrir un lien de chaque sorte en navigation privée, puis le même lien avec une clé modifiée d'un caractère (rien ne doit s'afficher).</li>
          <li>Paramètres du document : « Autoriser les éditeurs à modifier la structure » décoché, partage public au rôle attendu.</li>
          <li>Données personnelles : durée de conservation des candidatures et de l'émargement inscrite au registre avec le DPD.</li>
        </ul></section>`;
    zone.querySelector("#btn-imprimer-securite").onclick = () => window.print();
  }

  Admin.onglet("securite", { afficher });
})();
