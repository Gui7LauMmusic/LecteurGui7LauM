(() => {
    const config = window.GUI7LAUM_NOTIFICATIONS;
    const zone = document.getElementById("zone-notifications");
    const bouton = document.getElementById("bouton-notifications");
    const statut = document.getElementById("statut-notifications");

    if (!config || !zone || !bouton || !statut) return;

    const urlFonction = `${config.supabaseUrl}/functions/v1/push-subscribe`;

    function afficherStatut(message, erreur = false) {
        statut.textContent = message;
        statut.classList.toggle("erreur", erreur);
    }

    async function obtenirClePublique() {
        const reponse = await fetch(urlFonction, {
            method: "GET",
            headers: { "apikey": config.supabasePublishableKey }
        });
        const resultat = await reponse.json().catch(() => ({}));
        if (!reponse.ok || !resultat.applicationServerKey) {
            throw new Error(resultat.error || "Le service de notifications n'est pas encore configuré.");
        }
        return resultat.applicationServerKey;
    }

    function convertirCleBase64Url(cle) {
        const padding = "=".repeat((4 - cle.length % 4) % 4);
        const base64 = (cle + padding).replace(/-/g, "+").replace(/_/g, "/");
        const brut = atob(base64);
        return Uint8Array.from(brut, caractere => caractere.charCodeAt(0));
    }

    async function envoyerAbonnement(action, subscription) {
        const reponse = await fetch(urlFonction, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": config.supabasePublishableKey
            },
            body: JSON.stringify({
                action,
                subscription: subscription ? subscription.toJSON() : undefined,
                endpoint: subscription?.endpoint
            })
        });

        const resultat = await reponse.json().catch(() => ({}));
        if (!reponse.ok) {
            throw new Error(resultat.error || "L'enregistrement des notifications a échoué.");
        }
        return resultat;
    }

    async function actualiserEtat() {
        if (!("serviceWorker" in navigator) ||
            !("PushManager" in window) ||
            !("Notification" in window)) {
            zone.hidden = false;
            bouton.disabled = true;
            bouton.textContent = "Notifications non disponibles";
            afficherStatut("Ce navigateur ne permet pas les notifications push.");
            return;
        }

        try {
            await obtenirClePublique();
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.getSubscription();

            if (subscription && Notification.permission === "granted") {
                bouton.disabled = false;
                bouton.textContent = "Désactiver les notifications";
                afficherStatut("Tu es abonné aux nouveautés Gui7LauM.");
            } else if (Notification.permission === "denied") {
                bouton.disabled = true;
                bouton.textContent = "Notifications bloquées";
                afficherStatut("Tu peux modifier cette autorisation dans les réglages du navigateur.");
            } else {
                bouton.disabled = false;
                bouton.textContent = "Recevoir les nouveautés";
                afficherStatut("");
            }
        } catch (erreur) {
            console.warn("État des notifications indisponible :", erreur);
            bouton.disabled = true;
            bouton.textContent = "Notifications en préparation";
            afficherStatut(erreur.message || "Le service de notifications n'est pas encore configuré.");
        }
    }

    bouton.addEventListener("click", async () => {
        bouton.disabled = true;

        try {
            if (Notification.permission === "granted") {
                const registrationExistante = await navigator.serviceWorker.ready;
                const abonnementExistant = await registrationExistante.pushManager.getSubscription();

                if (abonnementExistant) {
                    await envoyerAbonnement("unsubscribe", abonnementExistant);
                    await abonnementExistant.unsubscribe();
                    afficherStatut("Tu ne recevras plus les notifications Gui7LauM.");
                    bouton.textContent = "Recevoir les nouveautés";
                    return;
                }
            }

            // La demande d'autorisation est faite directement depuis le clic de l'utilisateur.
            const permission = await Notification.requestPermission();
            if (permission !== "granted") {
                throw new Error("L'autorisation de notification n'a pas été accordée.");
            }

            const clePublique = await obtenirClePublique();
            const registration = await navigator.serviceWorker.ready;
            const subscription = await registration.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: convertirCleBase64Url(clePublique)
            });

            await envoyerAbonnement("subscribe", subscription);
            afficherStatut("C'est activé ! Tu recevras les prochaines nouveautés.");
            bouton.textContent = "Désactiver les notifications";
        } catch (erreur) {
            console.error("Activation des notifications impossible :", erreur);
            afficherStatut(erreur.message || "Impossible d'activer les notifications.", true);
        } finally {
            bouton.disabled = false;
        }
    });

    actualiserEtat();
})();
