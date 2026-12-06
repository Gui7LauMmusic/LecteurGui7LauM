(() => {
    const config = window.GUI7LAUM_NOTIFICATIONS;
    const connexion = document.getElementById("connexion-admin");
    const espace = document.getElementById("espace-admin");
    const champJeton = document.getElementById("jeton-admin");
    const messageConnexion = document.getElementById("message-connexion");
    const messageFormulaire = document.getElementById("message-formulaire");
    const typeSelect = document.getElementById("type-notification");
    const choixSortie = document.getElementById("choix-sortie");
    const selectMorceau = document.getElementById("morceau-sortie");
    const champTitre = document.getElementById("titre-notification");
    const champMessage = document.getElementById("message-notification");
    const champDate = document.getElementById("date-notification");
    const champLien = document.getElementById("lien-notification");
    const liste = document.getElementById("liste-notifications");

    let jeton = "";

    const baseSite = new URL("./", window.location.href);

    function afficherMessage(element, texte, type = "") {
        element.textContent = texte;
        element.className = `admin-message ${type}`.trim();
    }

    function valeurLocaleDate(date) {
        const decalage = date.getTimezoneOffset() * 60000;
        return new Date(date.getTime() - decalage).toISOString().slice(0, 16);
    }

    function urlDuLecteur(artisteId, albumId) {
        return `lecteur.html?artiste=${encodeURIComponent(artisteId)}&album=${encodeURIComponent(albumId)}`;
    }

    function chargerSortiesProgrammees() {
        selectMorceau.innerHTML = '<option value="">Choisir une chanson…</option>';

        for (const [artisteId, artiste] of Object.entries(artistes || {})) {
            for (const album of [...(artiste.albums || []), ...(artiste.singles || [])]) {
                for (const morceau of album.morceaux || []) {
                    if (!morceau.date || morceau.disponible) continue;

                    const date = new Date(`${morceau.date}T00:00:00`);
                    const aujourdHui = new Date();
                    aujourdHui.setHours(0, 0, 0, 0);
                    if (date < aujourdHui) continue;
                    const option = document.createElement("option");
                    option.value = JSON.stringify({
                        artisteId,
                        albumId: album.id,
                        titre: morceau.titre,
                        date: morceau.date,
                        album: album.titre
                    });
                    option.textContent = `${morceau.titre} — ${album.version || album.titre} (${morceau.date})`;
                    option.dataset.url = urlDuLecteur(artisteId, album.id);
                    selectMorceau.appendChild(option);
                }
            }
        }
    }

    function appliquerType() {
        choixSortie.hidden = typeSelect.value !== "release";
    }

    selectMorceau.addEventListener("change", () => {
        if (!selectMorceau.value) return;

        const morceau = JSON.parse(selectMorceau.value);
        champTitre.value = `🎵 Sortie : ${morceau.titre}`;
        champMessage.value = `Le titre « ${morceau.titre} » est maintenant disponible sur Gui7LauM !`;
        champDate.value = `${morceau.date}T18:00`;
        champLien.value = selectMorceau.selectedOptions[0].dataset.url;
    });

    typeSelect.addEventListener("change", appliquerType);
    chargerSortiesProgrammees();
    appliquerType();

    async function appelAdmin(action, donnees = {}) {
        const reponse = await fetch(`${config.supabaseUrl}/functions/v1/notifications-admin`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": config.supabasePublishableKey,
                "x-admin-token": jeton
            },
            body: JSON.stringify({ action, ...donnees })
        });

        const resultat = await reponse.json().catch(() => ({}));
        if (!reponse.ok) throw new Error(resultat.error || "La demande a échoué.");
        return resultat;
    }

    function libelleType(type) {
        return ({
            manual: "Annonce",
            update: "Mise à jour",
            release: "Sortie de chanson"
        })[type] || type;
    }

    function libelleStatut(statut) {
        return ({
            pending: "Programmée",
            processing: "En cours",
            sent: "Envoyée",
            failed: "Échec",
            cancelled: "Annulée"
        })[statut] || statut;
    }

    async function chargerHistorique() {
        liste.innerHTML = "<p>Chargement…</p>";

        try {
            const resultat = await appelAdmin("list");
            liste.replaceChildren();

            if (!resultat.notifications?.length) {
                liste.textContent = "Aucune notification pour le moment.";
                return;
            }

            for (const notification of resultat.notifications) {
                const carte = document.createElement("article");
                carte.className = "admin-notification";

                const titre = document.createElement("strong");
                titre.textContent = notification.title;

                const corps = document.createElement("p");
                corps.textContent = notification.body;

                const details = document.createElement("small");
                const date = new Date(notification.scheduled_at);
                details.textContent = `${libelleType(notification.type)} · ${date.toLocaleString("fr-FR")} · ${libelleStatut(notification.status)}` +
                    (notification.recipient_count != null ? ` · ${notification.recipient_count} destinataire(s)` : "");

                carte.append(titre, corps, details);

                if (notification.last_error) {
                    const erreur = document.createElement("p");
                    erreur.textContent = `Détail : ${notification.last_error}`;
                    carte.appendChild(erreur);
                }

                if (notification.status === "pending") {
                    const annuler = document.createElement("button");
                    annuler.type = "button";
                    annuler.className = "secondaire";
                    annuler.textContent = "Annuler";
                    annuler.addEventListener("click", async () => {
                        annuler.disabled = true;
                        try {
                            await appelAdmin("cancel", { id: notification.id });
                            await chargerHistorique();
                        } catch (erreur) {
                            afficherMessage(messageFormulaire, erreur.message, "erreur");
                            annuler.disabled = false;
                        }
                    });
                    carte.appendChild(annuler);
                }

                liste.appendChild(carte);
            }
        } catch (erreur) {
            liste.textContent = erreur.message;
        }
    }

    async function seConnecter() {
        jeton = champJeton.value.trim();
        if (!jeton) {
            afficherMessage(messageConnexion, "Saisis d'abord ta clé d'administration.", "erreur");
            return;
        }

        try {
            await appelAdmin("list");
            connexion.hidden = true;
            espace.hidden = false;
            afficherMessage(messageConnexion, "");
            await chargerHistorique();
        } catch (erreur) {
            jeton = "";
            afficherMessage(messageConnexion, "Clé incorrecte ou service pas encore configuré.", "erreur");
        }
    }

    document.getElementById("connexion-admin-bouton").addEventListener("click", seConnecter);
    champJeton.addEventListener("keydown", event => {
        if (event.key === "Enter") seConnecter();
    });
    document.getElementById("actualiser-historique").addEventListener("click", chargerHistorique);

    async function enregistrerNotification(immediat) {
        const titre = champTitre.value.trim();
        const corps = champMessage.value.trim();
        const lien = champLien.value.trim();

        if (!titre || !corps) {
            afficherMessage(messageFormulaire, "Ajoute un titre et un message.", "erreur");
            return;
        }

        let dateEnvoi;
        if (immediat) {
            dateEnvoi = new Date();
        } else {
            if (!champDate.value) {
                afficherMessage(messageFormulaire, "Choisis une date et une heure d'envoi.", "erreur");
                return;
            }
            dateEnvoi = new Date(champDate.value);
            if (Number.isNaN(dateEnvoi.getTime()) || dateEnvoi <= new Date()) {
                afficherMessage(messageFormulaire, "La date programmée doit être dans le futur.", "erreur");
                return;
            }
        }

        let destination;
        try {
            destination = new URL(lien || "index.html", baseSite);
            if (destination.origin !== baseSite.origin ||
                !destination.pathname.startsWith(baseSite.pathname)) {
                throw new Error();
            }
        } catch {
            afficherMessage(messageFormulaire, "Le lien doit pointer vers une page de ton lecteur Gui7LauM.", "erreur");
            return;
        }

        const boutons = [
            document.getElementById("envoyer-maintenant"),
            document.getElementById("programmer-notification")
        ];
        boutons.forEach(b => b.disabled = true);

        try {
            await appelAdmin("create", {
                type: typeSelect.value,
                title: titre,
                body: corps,
                target_url: destination.href,
                scheduled_at: dateEnvoi.toISOString()
            });

            afficherMessage(
                messageFormulaire,
                immediat ? "Notification envoyée (ou en cours d'envoi)." : "Notification programmée.",
                "succes"
            );
            await chargerHistorique();
        } catch (erreur) {
            afficherMessage(messageFormulaire, erreur.message, "erreur");
        } finally {
            boutons.forEach(b => b.disabled = false);
        }
    }

    document.getElementById("envoyer-maintenant").addEventListener("click", () => enregistrerNotification(true));
    document.getElementById("programmer-notification").addEventListener("click", () => enregistrerNotification(false));

    // Valeur initiale pratique : une heure à partir de maintenant.
    champDate.value = valeurLocaleDate(new Date(Date.now() + 60 * 60 * 1000));
})();
