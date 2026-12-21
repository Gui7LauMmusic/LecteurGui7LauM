const CACHE_NAME = "gui7laum-v29";
// Ne jamais modifier ni supprimer ce cache : il contient les téléchargements audio.
const CACHE_AUDIO_NAME = "gui7laum-audio-v1";

const FICHIERS_A_METTRE_EN_CACHE = [
    "./",
    "./index.html",
    "./app-shell.html",
    "./artiste.html",
    "./versions.html",
    "./lecteur.html",
    "./manifest.json",
    "./css/style.css",
    "./js/artistes.js",
    "./js/lecteur.js",
    "./js/likes.js",
    "./js/notifications-config.js",
    "./js/notifications.js",
    "./admin-notifications.html",
    "./js/admin-notifications.js",
    "./images/artistes/gui7laum/Profil.png",
    "./images/artistes/gui7laum-ia/Profil.png",
    "./images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi.png",
    "./images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (version acoustique).png",
    "./images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (Piano-Voix).png",
    "./images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est.png",
    "./images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (version acoustique).png",
    "./images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (Piano-voix).jpg",
    "./images/pochettes/pochette-a-venir.svg",
    "./images/icones/icon-192.png",
    "./images/icones/icon-512.png"
];

self.addEventListener("install", event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        await cache.addAll(FICHIERS_A_METTRE_EN_CACHE);
        await self.skipWaiting();
    })());
});

self.addEventListener("activate", event => {
    event.waitUntil((async () => {
        const noms = await caches.keys();
        await Promise.all(noms
            .filter(nom => nom !== CACHE_NAME && nom !== CACHE_AUDIO_NAME)
            .map(nom => caches.delete(nom)));
        await self.clients.claim();
    })());
});

// Ancien emplacement des fichiers du premier EP. Si l'utilisateur avait
// téléchargé un titre avant le rangement des dossiers, on continue de le
// retrouver dans le cache audio historique.
function ancienneUrlAudio(url) {
    let chemin;
    try {
        chemin = decodeURIComponent(url.pathname);
    } catch (_) {
        chemin = url.pathname;
    }

    const remplacements = [
        [
            "/musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (version acoustique)/",
            "/musique/gui7laum-ia/Elle e(s)t moi (version acoustique)/"
        ],
        [
            "/musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (Piano-voix)/",
            "/musique/gui7laum-ia/Elle e(s)t moi (Piano-voix)/"
        ],
        [
            "/musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi/",
            "/musique/gui7laum-ia/Elle e(s)t moi/"
        ]
    ];

    for (const [nouveau, ancien] of remplacements) {
        if (chemin.includes(nouveau)) {
            const cheminAncien = chemin.replace(nouveau, ancien);
            return new URL(cheminAncien, url.origin).href;
        }
    }
    return null;
}

self.addEventListener("fetch", event => {
    const requete = event.request;
    if (requete.method !== "GET") return;

    const url = new URL(requete.url);
    if (url.origin !== self.location.origin) return;

    // Cache audio indépendant des versions du site : on le conserve et on
    // accepte aussi les anciennes URL du premier EP.
    if (url.pathname.toLowerCase().endsWith(".mp3")) {
        event.respondWith((async () => {
            const cache = await caches.open(CACHE_AUDIO_NAME);
            const audioEnCache = await cache.match(requete, { ignoreSearch: true });
            if (audioEnCache) return audioEnCache;

            const urlAncienne = ancienneUrlAudio(url);
            if (urlAncienne) {
                const ancienAudio = await cache.match(urlAncienne, { ignoreSearch: true });
                if (ancienAudio) {
                    await cache.put(requete, ancienAudio.clone());
                    return ancienAudio;
                }
            }

            return fetch(requete);
        })());
        return;
    }

    // Cache-first pour les pages et ressources de l'application : l'accueil
    // s'affiche immédiatement. Le nouveau cache est actualisé à chaque
    // publication du service worker, sans attendre le réseau à chaque ouverture.
    event.respondWith((async () => {
        const cache = await caches.open(CACHE_NAME);
        const ressourceEnCache = await cache.match(requete, { ignoreSearch: true });
        if (ressourceEnCache) return ressourceEnCache;

        const reponse = await fetch(requete);
        if (reponse.ok) {
            await cache.put(requete, reponse.clone());
        }
        return reponse;
    })());
});

// Réception des notifications push, même lorsque le lecteur est fermé.
self.addEventListener("push", event => {
    let donnees = {};
    try {
        donnees = event.data ? event.data.json() : {};
    } catch (erreur) {
        donnees = { title: "Gui7LauM", body: "Une nouveauté est disponible." };
    }

    const titre = donnees.title || "Gui7LauM";
    const options = {
        body: donnees.body || "Une nouveauté est disponible.",
        icon: "./images/icones/icon-192.png",
        badge: "./images/icones/icon-192.png",
        tag: donnees.tag || "gui7laum-nouveaute",
        renotify: true,
        data: { url: donnees.url || "./index.html" }
    };

    event.waitUntil(self.registration.showNotification(titre, options));
});

self.addEventListener("notificationclick", event => {
    event.notification.close();

    const destination = new URL(
        event.notification.data?.url || "./index.html",
        self.registration.scope
    );

    event.waitUntil((async () => {
        const fenetres = await self.clients.matchAll({
            type: "window",
            includeUncontrolled: true
        });

        for (const fenetre of fenetres) {
            const urlFenetre = new URL(fenetre.url);
            if (urlFenetre.origin === destination.origin) {
                if (urlFenetre.pathname.endsWith("/app-shell.html")) {
                    fenetre.postMessage({ type: "gui7laum-navigate", url: destination.href });
                    return fenetre.focus();
                }
                await fenetre.navigate(destination.href);
                return fenetre.focus();
            }
        }

        return self.clients.openWindow(destination.href);
    })());
});
