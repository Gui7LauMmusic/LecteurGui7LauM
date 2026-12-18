let likesInitialises = false;
let promesseInitialisationLikes = null;

const parametres = new URLSearchParams(window.location.search);

const idArtiste = parametres.get("artiste");
const idAlbum = parametres.get("album");

const artiste = artistes[idArtiste];

if (!artiste) {
    document.body.innerHTML = "<h1>Artiste introuvable</h1>";
    throw new Error("Artiste introuvable");
}

const album = artiste.albums.find(album => album.id === idAlbum);

if (!album) {
    document.body.innerHTML = "<h1>Album introuvable</h1>";
    throw new Error("Album introuvable");
}

// Retour explicite vers le choix des versions de l'EP.
const lienRetourVersions = document.getElementById("retour-versions");
if (lienRetourVersions) {
    if (album.epId) {
        lienRetourVersions.href = `versions.html?artiste=${encodeURIComponent(idArtiste)}&ep=${encodeURIComponent(album.epId)}`;
        lienRetourVersions.textContent = "← Retour aux versions";
    } else {
        lienRetourVersions.href = `artiste.html?id=${encodeURIComponent(idArtiste)}`;
        lienRetourVersions.textContent = "← Retour à l'artiste";
    }
}

/* =========================
   NAVIGATION ENTRE VERSIONS
   ========================= */

// Les versions sont déterminées depuis l'EP courant : le même mécanisme
// fonctionne pour le premier comme pour le deuxième EP.
const destinations = (artiste.albums || []).filter(
    autreAlbum => autreAlbum.epId === album.epId && autreAlbum.id !== idAlbum
);

const liensVersion = [
    document.getElementById("lien-version"),
    document.getElementById("lien-version-2")
];

liensVersion.forEach((lien, index) => {
    if (!lien) return;

    const destination = destinations[index];
    if (!destination) {
        lien.hidden = true;
        return;
    }

    lien.textContent = `🎧 Écouter ${String(destination.version || destination.titre).toLowerCase()}`;
    lien.href = `lecteur.html?artiste=${encodeURIComponent(idArtiste)}&album=${encodeURIComponent(destination.id)}&navigation=versions`;
    lien.hidden = false;
});


/* =========================
   ELEMENTS
   ========================= */

const titreAlbum = document.getElementById("titre-album");
const artisteActuel = document.getElementById("artiste-actuel");
const morceauActuelElement = document.getElementById("morceau-actuel");

const pochette = document.getElementById("pochette");
const listeMorceaux = document.getElementById("liste-morceaux");

// L'élément audio appartient à l'application hôte lorsqu'elle est ouverte
// dans le shell. Il survit ainsi aux changements de page dans l'iframe.
const audio = (window.parent !== window && window.parent.document.getElementById("audio-global"))
    ? window.parent.document.getElementById("audio-global")
    : document.getElementById("audio");
const audioListenersController = new AbortController();

function publierEtatMiniLecteur(index = morceauActuel) {
    if (window.parent === window || !window.parent.postMessage || index < 0 || !album.morceaux[index]) return;
    const morceau = album.morceaux[index];
    window.parent.postMessage({
        type: "gui7laum-player-track",
        track: {
            artisteId: idArtiste,
            albumId: idAlbum,
            index,
            artiste: artiste.nom,
            album: album.titre,
            titre: morceau.titre,
            pochette: album.pochette,
            fichierParoles: morceau.fichierParoles || ''
        }
    }, window.location.origin);
}

const boutonLecturePause = document.getElementById("lecture-pause");
const boutonStop = document.getElementById("stop");
const boutonPrecedent = document.getElementById("precedent");
const boutonSuivant = document.getElementById("suivant");
const boutonPartager = document.getElementById("partager");
const boutonAleatoire = document.getElementById("aleatoire");
const boutonRepetition = document.getElementById("repetition");
const boutonParolesActuelles =
    document.getElementById("paroles-actuelles");

const boutonTelechargerAlbum =
    document.getElementById("telecharger-album");

const barreProgression = document.querySelector(".barre-progression");
const progression = document.getElementById("progression");

const tempsActuel = document.getElementById("temps-actuel");
const dureeTotale = document.getElementById("duree-totale");

const volume = document.getElementById("volume");
const boutonMuet = document.getElementById("muet");


/* =========================
   VARIABLES
   ========================= */

let morceauActuel = -1;

// Le lecteur central peut avancer/reculer sans recharger la page d'EP.
// On synchronise alors la sélection visuelle lorsque l'EP affiché est le même.
window.addEventListener("message", event => {
    if (event.origin !== window.location.origin || event.data?.type !== "gui7laum-mini-track-changed") return;
    const track = event.data.track;
    if (!track || track.albumId !== idAlbum) return;
    const index = Number(track.index);
    if (!Number.isInteger(index) || index < 0 || index >= album.morceaux.length) return;
    morceauActuel = index;
    morceauActuelElement.textContent = album.morceaux[index].titre;
    boutonParolesActuelles.dataset.index = String(index);
    mettreAJourSelection();
});

const memeAlbumDejaCharge = audio.dataset.albumId === idAlbum;
if (!memeAlbumDejaCharge) {
    delete audio.dataset.modeAleatoire;
    delete audio.dataset.modeRepetition;
}
let modeAleatoire = memeAlbumDejaCharge && audio.dataset.modeAleatoire === "true";
let ordreAleatoire = [];
let positionAleatoire = -1;

// Reprise de lecture : la sauvegarde est propre à chaque album.
function sauvegarderProgression() {
    if (!idAlbum || morceauActuel < 0) return;
    try {
        localStorage.setItem("dernierMorceau_" + idAlbum, String(morceauActuel));
        localStorage.setItem("dernierePosition_" + idAlbum, String(audio.currentTime || 0));
    } catch (erreur) {
        console.warn("Impossible de sauvegarder la progression :", erreur);
    }
}

let modeRepetition = memeAlbumDejaCharge
    ? (audio.dataset.modeRepetition || "aucun")
    : "aucun";

let volumeAvantMuet = 1;

let angleDisque = 0;
let rotationEnCours = false;
let derniereRotation = null;
let animationDisque = null;

const CACHE_AUDIO_NAME = "gui7laum-audio-v1";

// Après le rangement des fichiers par EP, certains anciens téléchargements
// restent enregistrés sous leurs anciennes URL. On les retrouve puis on les
// recopie sous la nouvelle URL sans vider ni renommer le cache audio.
async function obtenirAudioEnCache(morceau) {
    const cache = await caches.open(CACHE_AUDIO_NAME);
    let reponse = await cache.match(morceau.fichier);

    if (!reponse && morceau.ancienFichier) {
        reponse = await cache.match(morceau.ancienFichier);
        if (reponse) {
            await cache.put(morceau.fichier, reponse.clone());
        }
    }
    return reponse;
}


/* =========================
   ROTATION DU DISQUE
   ========================= */

function animerDisque(timestamp) {

    if (!rotationEnCours) {
        animationDisque = null;
        derniereRotation = null;
        return;
    }

    if (derniereRotation === null) {
        derniereRotation = timestamp;
    }

    const difference = timestamp - derniereRotation;

    angleDisque += difference * 0.045;

    if (angleDisque >= 360) {
        angleDisque -= 360;
    }

    pochette.style.transform = `rotate(${angleDisque}deg)`;

    derniereRotation = timestamp;

    animationDisque = requestAnimationFrame(animerDisque);
}


/* =========================
   INFORMATIONS DE BASE
   ========================= */

titreAlbum.textContent = album.titre;
artisteActuel.textContent = artiste.nom;

pochette.src = album.pochette || "images/pochettes/pochette-a-venir.svg";
pochette.alt = album.pochetteAvenir ? "Pochette à venir" : album.titre;



/* =========================
   DISPONIBILITE
   ========================= */

function estDisponible(morceau) {

    if (morceau.disponible) {
        return true;
    }

    if (!morceau.date) {
        return false;
    }

    const dateSortie = new Date(morceau.date + "T00:00:00");

    return new Date() >= dateSortie;
}


/* =========================
   TELECHARGEMENT HORS LIGNE
   ========================= */

async function estMorceauTelecharge(morceau) {

    try {

        const reponse = await obtenirAudioEnCache(morceau);
        return !!reponse;

    } catch (erreur) {

        console.error(
            "Impossible de vérifier le téléchargement :",
            erreur
        );

        return false;
    }
}


/* =========================
   MISE A JOUR DES PASTILLES
   ========================= */

async function mettreAJourPastillesTelechargement() {

    const boutons =
        document.querySelectorAll(
            ".bouton-telechargement"
        );

    for (const bouton of boutons) {

        const index = Number(bouton.dataset.index);

        const morceau = album.morceaux[index];

        if (!morceau) {
            continue;
        }

        const telecharge =
            await estMorceauTelecharge(morceau);

        if (telecharge) {

            bouton.textContent = "🟢";

            bouton.title =
                "Supprimer le téléchargement";

        } else {

            bouton.textContent = "⚪";

            bouton.title =
                "Télécharger pour écouter hors connexion";
        }
    }
}


/* =========================
   VERIFICATION ALBUM
   ========================= */

async function albumEstEntierementTelecharge() {

    const morceauxDisponibles =
        album.morceaux.filter(morceau =>
            estDisponible(morceau)
        );

    if (morceauxDisponibles.length === 0) {
        return false;
    }

    for (const morceau of morceauxDisponibles) {

        const telecharge =
            await estMorceauTelecharge(morceau);

        if (!telecharge) {
            return false;
        }
    }

    return true;
}


/* =========================
   MISE A JOUR BOUTON ALBUM
   ========================= */

async function mettreAJourBoutonAlbum() {

    if (!boutonTelechargerAlbum) {
        return;
    }

    const albumTelecharge =
        await albumEstEntierementTelecharge();

    if (albumTelecharge) {

        boutonTelechargerAlbum.textContent =
            "🟢 Album téléchargé";

        boutonTelechargerAlbum.title =
            "Supprimer le téléchargement de l'album";

        boutonTelechargerAlbum.classList.add(
            "album-telecharge"
        );

    } else {

        boutonTelechargerAlbum.textContent =
            "↓ Télécharger l'album";

        boutonTelechargerAlbum.title =
            "Télécharger les morceaux disponibles";

        boutonTelechargerAlbum.classList.remove(
            "album-telecharge"
        );
    }
}


/* =========================
   TELECHARGER UN MORCEAU
   ========================= */

async function telechargerMorceau(morceau, bouton) {

    if (!estDisponible(morceau)) {
        return;
    }

    bouton.disabled = true;
    bouton.textContent = "⏳";

    try {

        const reponse = await fetch(morceau.fichier);

        if (!reponse.ok) {
            throw new Error(
                "Impossible de télécharger le morceau"
            );
        }

        const cache =
            await caches.open(CACHE_AUDIO_NAME);

        await cache.put(
            morceau.fichier,
            reponse.clone()
        );

        bouton.textContent = "🟢";

        bouton.title =
            "Supprimer le téléchargement";

    } catch (erreur) {

        console.error(erreur);

        bouton.textContent = "⚪";

        bouton.title =
            "Télécharger pour écouter hors connexion";

        alert(
            "Impossible de télécharger ce morceau. Vérifie ta connexion Internet."
        );

    } finally {

        bouton.disabled = false;

        await mettreAJourBoutonAlbum();
    }
}


/* =========================
   SUPPRIMER UN MORCEAU
   ========================= */

async function supprimerTelechargement(morceau, bouton) {

    bouton.disabled = true;
    bouton.textContent = "⏳";

    try {

        const cache =
            await caches.open(CACHE_AUDIO_NAME);

        await cache.delete(morceau.fichier);
        if (morceau.ancienFichier) await cache.delete(morceau.ancienFichier);

        bouton.textContent = "⚪";

        bouton.title =
            "Télécharger pour écouter hors connexion";

    } catch (erreur) {

        console.error(erreur);

        bouton.textContent = "🟢";

        bouton.title =
            "Supprimer le téléchargement";

    } finally {

        bouton.disabled = false;

        await mettreAJourBoutonAlbum();
    }
}


/* =========================
   CHANGER ETAT MORCEAU
   ========================= */

async function changerEtatTelechargement(
    morceau,
    bouton
) {

    const telecharge =
        await estMorceauTelecharge(morceau);

    if (telecharge) {

        await supprimerTelechargement(
            morceau,
            bouton
        );

    } else {

        await telechargerMorceau(
            morceau,
            bouton
        );
    }
}


/* =========================
   TELECHARGER / SUPPRIMER ALBUM
   ========================= */

async function telechargerAlbum() {
    if (!boutonTelechargerAlbum) return;

    const albumTelecharge = await albumEstEntierementTelecharge();
    boutonTelechargerAlbum.disabled = true;

    if (albumTelecharge) {
        boutonTelechargerAlbum.textContent = "⏳ Suppression...";
        try {
            const cache = await caches.open(CACHE_AUDIO_NAME);
            const morceauxDisponibles = album.morceaux.filter(morceau => estDisponible(morceau));
            for (const morceau of morceauxDisponibles) {
                await cache.delete(morceau.fichier);
                if (morceau.ancienFichier) await cache.delete(morceau.ancienFichier);
            }
            await mettreAJourPastillesTelechargement();
        } catch (erreur) {
            console.error("Erreur lors de la suppression de l'album :", erreur);
            alert("Impossible de supprimer le téléchargement de l'album. " + (erreur?.message || ""));
        }
    } else {
        const morceauxDisponibles = album.morceaux.filter(morceau => estDisponible(morceau));
        let morceauEnCours = null;
        let nombreTelecharges = 0;
        boutonTelechargerAlbum.textContent = "⏳ Préparation...";

        try {
            const cache = await caches.open(CACHE_AUDIO_NAME);

            for (const morceau of morceauxDisponibles) {
                morceauEnCours = morceau;
                const dejaTelecharge = await obtenirAudioEnCache(morceau);
                if (dejaTelecharge) {
                    nombreTelecharges++;
                    boutonTelechargerAlbum.textContent = `⏳ ${nombreTelecharges}/${morceauxDisponibles.length}`;
                    continue;
                }

                boutonTelechargerAlbum.textContent =
                    `⏳ ${nombreTelecharges + 1}/${morceauxDisponibles.length}`;

                let derniereErreur = null;
                for (let tentative = 1; tentative <= 3; tentative++) {
                    try {
                        const reponse = await fetch(morceau.fichier, { cache: "no-store" });
                        if (!reponse.ok) {
                            throw new Error(`Erreur HTTP ${reponse.status}`);
                        }
                        await cache.put(morceau.fichier, reponse.clone());
                        derniereErreur = null;
                        break;
                    } catch (erreur) {
                        derniereErreur = erreur;
                        const stockagePlein =
                            erreur?.name === "QuotaExceededError" ||
                            /quota|storage.*full|disk.*full/i.test(String(erreur?.message || ""));
                        if (stockagePlein) {
                            throw new Error("Espace de stockage insuffisant sur cet appareil. Libère de l'espace puis réessaie.");
                        }
                        if (tentative < 3 && (erreur instanceof TypeError || /HTTP 5\d\d|HTTP 429/.test(erreur?.message || ""))) {
                            await new Promise(resolve => setTimeout(resolve, 700 * tentative));
                        } else {
                            throw erreur;
                        }
                    }
                }

                if (derniereErreur) throw derniereErreur;
                nombreTelecharges++;
                await mettreAJourPastillesTelechargement();
            }
        } catch (erreur) {
            console.error("Échec du téléchargement de l'album :", {
                titre: morceauEnCours?.titre,
                fichier: morceauEnCours?.fichier,
                erreur
            });
            const titreBloquant = morceauEnCours?.titre
                ? `\nMorceau concerné : ${morceauEnCours.titre}.`
                : "";
            const detail = erreur?.name === "QuotaExceededError"
                ? "Espace de stockage insuffisant sur cet appareil. Libère de l'espace puis réessaie."
                : (erreur?.message || "Erreur inconnue.");
            alert(
                `Le téléchargement de l'album s'est arrêté après ${nombreTelecharges} morceau(x).${titreBloquant}\n\nDétail : ${detail}\n\nLes morceaux déjà téléchargés sont conservés. Tu peux relancer le téléchargement pour reprendre.`
            );
        }
    }

    boutonTelechargerAlbum.disabled = false;
    await mettreAJourPastillesTelechargement();
    await mettreAJourBoutonAlbum();
}

/* =========================
   AFFICHAGE DES MORCEAUX
   ========================= */

async function afficherMorceaux() {
    // Afficher le lecteur sans attendre Supabase : un réseau lent ou
    // indisponible ne doit pas empêcher l'ouverture d'un lien partagé.
    const lancerInitialisationLikes = !likesInitialises;
    likesInitialises = true;

    listeMorceaux.innerHTML = "";

    album.morceaux.forEach((morceau, index) => {

        const ligne = document.createElement("div");

        ligne.className = "morceau";

        if (estDisponible(morceau)) {

            ligne.classList.add("disponible");

            const duree = document.createElement("span");

            duree.className =
                "duree-morceau";

            ligne.innerHTML = `
                <span class="numero">${String(index + 1).padStart(2, "0")}.</span>
                <span class="titre">${morceau.titre}</span>
            `;

            ligne.appendChild(duree);
const idLike =
                `${idAlbum}-${String(index + 1).padStart(2, "0")}`;

            const boutonLike = document.createElement("button");
            boutonLike.className = "bouton-like";
            boutonLike.dataset.likeId = idLike;
            boutonLike.type = "button";

            const etatLike = obtenirLike(idLike);

            boutonLike.textContent =
                `${etatLike.actif ? "♥" : "♡"} ${etatLike.compte}`;

            boutonLike.classList.toggle(
                "like-actif",
                etatLike.actif
            );

            boutonLike.title = "J'aime ce morceau";

            boutonLike.addEventListener("click", async event => {
                event.stopPropagation();

                boutonLike.disabled = true;

                if (promesseInitialisationLikes) {
                    await promesseInitialisationLikes;
                }

                const nouvelEtat = await changerLike(idLike);

                if (nouvelEtat) {
                    boutonLike.textContent =
                        `${nouvelEtat.actif ? "♥" : "♡"} ${nouvelEtat.compte}`;

                    boutonLike.classList.toggle(
                        "like-actif",
                        nouvelEtat.actif
                    );
                }

                boutonLike.disabled = false;
            });

            ligne.appendChild(boutonLike);

            const boutonTelechargement =
                document.createElement("button");

            boutonTelechargement.className =
                "bouton-telechargement";

            boutonTelechargement.dataset.index =
                index;

            boutonTelechargement.textContent =
                "⚪";

            boutonTelechargement.title =
                "Télécharger pour écouter hors connexion";

            boutonTelechargement.addEventListener(
                "click",
                event => {

                    event.stopPropagation();

                    changerEtatTelechargement(
                        morceau,
                        boutonTelechargement
                    );
                }
            );

            ligne.appendChild(
                boutonTelechargement
            );

            ligne.addEventListener(
                "click",
                () => {
                    jouerMorceau(index);
                }
            );

        } else {

            ligne.classList.add("a-venir");

            const dateFormatee = morceau.date
                ? new Date(morceau.date + "T00:00:00").toLocaleDateString(
                    "fr-FR",
                    {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric"
                    }
                )
                : "Date à venir";

            ligne.innerHTML = `
                <span class="numero">${String(index + 1).padStart(2, "0")}.</span>
                <span class="date-sortie">${dateFormatee}</span>
                <span class="cadenas">🔒</span>
            `;
        }

        listeMorceaux.appendChild(ligne);
    });

    // Les informations de téléchargement sont secondaires : elles ne
    // doivent pas retarder la sélection d'un morceau via son URL.
    mettreAJourPastillesTelechargement().catch(erreur =>
        console.warn("État des téléchargements indisponible :", erreur)
    );
    mettreAJourBoutonAlbum().catch(erreur =>
        console.warn("État du téléchargement de l'album indisponible :", erreur)
    );

    mettreAJourSelection();

    if (lancerInitialisationLikes) {
        promesseInitialisationLikes = initialiserLikes().then(() => {
            document.querySelectorAll(".bouton-like").forEach(bouton => {
                const etat = obtenirLike(bouton.dataset.likeId);
                bouton.textContent = `${etat.actif ? "♥" : "♡"} ${etat.compte}`;
                bouton.classList.toggle("like-actif", etat.actif);
            });
        }).catch(erreur => {
            console.warn("Likes indisponibles :", erreur);
        });
    }
}


/* =========================
   LECTURE D'UN MORCEAU
   ========================= */

async function jouerMorceau(index, conserverOrdreAleatoire = false) {

    const morceau = album.morceaux[index];

    if (!estDisponible(morceau)) {
        return;
    }

    rotationEnCours = false;
    angleDisque = 0;
    derniereRotation = null;

    pochette.style.transform =
        "rotate(0deg)";

    morceauActuel = index;
    synchroniserPositionAleatoire(index, !conserverOrdreAleatoire);

    morceauActuelElement.textContent =
        morceau.titre;

    boutonParolesActuelles.dataset.index =
        index;

    try {

        const fichierEnCache =
            await obtenirAudioEnCache(morceau);

        const horsLigne =
            !navigator.onLine;

        /*
         * Hors connexion :
         * seul un morceau réellement téléchargé
         * peut être lu.
         */

        if (horsLigne && !fichierEnCache) {

            alert(
                "Ce morceau n'est pas téléchargé pour une écoute hors connexion."
            );

            return;
        }


        if (fichierEnCache) {

            if (audio._urlLocale) {
                URL.revokeObjectURL(
                    audio._urlLocale
                );
            }

            const blob =
                await fichierEnCache.blob();

            audio._urlLocale =
                URL.createObjectURL(blob);

            audio.src =
                audio._urlLocale;

        } else {

            audio.src =
                morceau.fichier;
        }

        audio.dataset.albumId = idAlbum;
        audio.dataset.trackIndex = String(index);
        audio.dataset.artistId = idArtiste;
        publierEtatMiniLecteur(index);
        audio.load();

        try {
            await audio.play();
            boutonLecturePause.title = "Pause";
        } catch (erreurLecture) {
            // Les navigateurs intégrés (dont Facebook) peuvent interdire
            // la lecture automatique. Le morceau reste sélectionné :
            // l'utilisateur peut démarrer avec le bouton Lecture.
            if (erreurLecture.name === "NotAllowedError") {
                boutonLecturePause.title = "Appuie pour démarrer la lecture";
            } else {
                throw erreurLecture;
            }
        }

        mettreAJourSelection();

    } catch (erreur) {
        console.error("Impossible de lire le morceau :", erreur);
    }
}

/* =========================
   SELECTION VISUELLE
   ========================= */

function mettreAJourSelection() {

    const lignes =
        document.querySelectorAll(".morceau");

    lignes.forEach((ligne, index) => {

        ligne.classList.toggle(
            "en-lecture",
            index === morceauActuel
        );
    });
}


/* =========================
   LECTURE / PAUSE
   ========================= */

boutonLecturePause.addEventListener(
    "click",
    () => {

        if (morceauActuel === -1) {

            let premierDisponible =
                album.morceaux.findIndex(
                    morceau =>
                        estDisponible(morceau)
                );

            if (premierDisponible !== -1) {
                jouerMorceau(
                    premierDisponible
                );
            }

            return;
        }

        if (audio.paused) {
            audio.play();
        } else {
            sauvegarderProgression();
            audio.pause();
        }
    }
);


/* =========================
   STOP
   ========================= */

boutonStop.addEventListener(
    "click",
    () => {

        audio.pause();

        audio.currentTime = 0;

        rotationEnCours = false;
        angleDisque = 0;
        derniereRotation = null;

        pochette.style.transform =
            "rotate(0deg)";

        mettreAJourProgression();
    }
);


/* =========================
   NAVIGATION / ORDRE ALEATOIRE
   ========================= */

function indicesDisponibles() {
    return album.morceaux
        .map((morceau, index) => ({ morceau, index }))
        .filter(element => estDisponible(element.morceau))
        .map(element => element.index);
}

function melangerIndices(indices) {
    const melanges = [...indices];
    for (let i = melanges.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [melanges[i], melanges[j]] = [melanges[j], melanges[i]];
    }
    return melanges;
}

function preparerOrdreAleatoire(indexDeDepart = morceauActuel, nouveauCycle = false) {
    const disponibles = indicesDisponibles();
    if (disponibles.length === 0) {
        ordreAleatoire = [];
        positionAleatoire = -1;
        return;
    }

    if (nouveauCycle || !disponibles.includes(indexDeDepart)) {
        ordreAleatoire = melangerIndices(disponibles);
        // Évite si possible de commencer un nouveau cycle par le même titre
        // que celui qui vient de terminer le précédent.
        if (nouveauCycle && ordreAleatoire.length > 1 && ordreAleatoire[0] === indexDeDepart) {
            const autrePosition = 1 + Math.floor(Math.random() * (ordreAleatoire.length - 1));
            [ordreAleatoire[0], ordreAleatoire[autrePosition]] = [ordreAleatoire[autrePosition], ordreAleatoire[0]];
        }
        positionAleatoire = ordreAleatoire.indexOf(indexDeDepart);
        return;
    }

    const reste = melangerIndices(disponibles.filter(index => index !== indexDeDepart));
    ordreAleatoire = [indexDeDepart, ...reste];
    positionAleatoire = 0;
}

function synchroniserPositionAleatoire(index, reinitialiser = false) {
    if (!modeAleatoire) return;

    if (reinitialiser || !ordreAleatoire.includes(index)) {
        preparerOrdreAleatoire(index);
        return;
    }

    positionAleatoire = ordreAleatoire.indexOf(index);
}

boutonPrecedent.addEventListener("click", () => {
    if (morceauActuel === -1) return;

    if (modeAleatoire) {
        if (positionAleatoire > 0) {
            jouerMorceau(ordreAleatoire[positionAleatoire - 1], true);
        }
        return;
    }

    let index = morceauActuel - 1;
    while (index >= 0 && !estDisponible(album.morceaux[index])) index--;
    if (index >= 0) jouerMorceau(index, true);
});

boutonSuivant.addEventListener("click", () => jouerSuivant());

function jouerSuivant() {
    if (morceauActuel === -1) return;

    if (modeAleatoire) {
        if (positionAleatoire < ordreAleatoire.length - 1) {
            jouerMorceau(ordreAleatoire[positionAleatoire + 1], true);
        } else if (modeRepetition === "liste") {
            preparerOrdreAleatoire(morceauActuel, true);
            if (ordreAleatoire.length > 0) {
                positionAleatoire = 0;
                jouerMorceau(ordreAleatoire[0], true);
            }
        }
        return;
    }

    let index = morceauActuel + 1;
    while (index < album.morceaux.length && !estDisponible(album.morceaux[index])) index++;

    if (index < album.morceaux.length) {
        jouerMorceau(index, true);
    } else if (modeRepetition === "liste") {
        const premierDisponible = album.morceaux.findIndex(morceau => estDisponible(morceau));
        if (premierDisponible !== -1) jouerMorceau(premierDisponible, true);
    }
}

/* =========================
   ALEATOIRE
   ========================= */

boutonAleatoire.addEventListener("click", () => {
    modeAleatoire = !modeAleatoire;
    audio.dataset.modeAleatoire = String(modeAleatoire);

    boutonAleatoire.classList.toggle("actif", modeAleatoire);
    boutonAleatoire.innerHTML = modeAleatoire ? `
        <svg viewBox="0 0 24 24" class="icone-commande">
            <path d="M3 7h2c5 0 7 10 12 10h4"/>
            <path d="M17 13l4 4-4 4"/>
            <path d="M3 17h2c2 0 3.5-2 5-4"/>
            <path d="M14 7c1-1 2-2 3-2h4"/>
            <path d="M17 1l4 4-4 4"/>
        </svg>
    ` : `
        <svg viewBox="0 0 24 24" class="icone-commande">
            <path d="M3 7h18"/>
            <path d="M17 3l4 4-4 4"/>
            <path d="M3 17h18"/>
            <path d="M17 13l4 4-4 4"/>
        </svg>
    `;

    if (modeAleatoire) {
        preparerOrdreAleatoire(morceauActuel);
    } else {
        ordreAleatoire = [];
        positionAleatoire = -1;
    }
});

function morceauAleatoire() {
    // Conservée comme fonction de compatibilité avec les autres commandes.
    const disponibles = indicesDisponibles().filter(index => index !== morceauActuel);
    if (disponibles.length === 0) return -1;
    return disponibles[Math.floor(Math.random() * disponibles.length)];
}


/* =========================
   REPETITION
   ========================= */

boutonRepetition.addEventListener(
    "click",
    () => {

        if (
            modeRepetition === "aucun"
        ) {

            modeRepetition = "titre";

            boutonRepetition.innerHTML = `
    <svg viewBox="0 0 24 24" class="icone-commande">
        <path d="M17 2l4 4-4 4"/>
        <path d="M3 11V9a3 3 0 0 1 3-3h15"/>
        <path d="M7 22l-4-4 4-4"/>
        <path d="M21 13v2a3 3 0 0 1-3 3H3"/>
        <text x="12" y="15" text-anchor="middle">1</text>
    </svg>
`;

            boutonRepetition.classList.remove(
                "repetition-liste"
            );

            boutonRepetition.classList.add(
                "actif"
            );

            boutonRepetition.title =
                "Répéter le titre";

        } else if (
            modeRepetition === "titre"
        ) {

            modeRepetition = "liste";

            boutonRepetition.innerHTML = `
    <svg viewBox="0 0 24 24" class="icone-commande">
        <path d="M17 2l4 4-4 4"/>
        <path d="M3 11V9a3 3 0 0 1 3-3h15"/>
        <path d="M7 22l-4-4 4-4"/>
        <path d="M21 13v2a3 3 0 0 1-3 3H3"/>
    </svg>
`;

            boutonRepetition.classList.remove(
                "actif"
            );

            boutonRepetition.classList.add(
                "repetition-liste"
            );

            boutonRepetition.title =
                "Répéter l'album";

        } else {

            modeRepetition = "aucun";

            boutonRepetition.innerHTML = `
    <svg viewBox="0 0 24 24" class="icone-commande">
        <path d="M17 2l4 4-4 4"/>
        <path d="M3 11V9a3 3 0 0 1 3-3h15"/>
        <path d="M7 22l-4-4 4-4"/>
        <path d="M21 13v2a3 3 0 0 1-3 3H3"/>
        <path d="M5 5l14 14" stroke-width="3"/>
    </svg>
`;

            boutonRepetition.classList.remove(
                "actif"
            );

            boutonRepetition.classList.remove(
                "repetition-liste"
            );

            boutonRepetition.title =
                "Répétition désactivée";
        }
        audio.dataset.modeRepetition = modeRepetition;
    }
);

// Restaure visuellement les modes conservés par le lecteur global.
if (modeAleatoire) {
    boutonAleatoire.classList.add("actif");
    boutonAleatoire.innerHTML = `
        <svg viewBox="0 0 24 24" class="icone-commande">
            <path d="M3 7h2c5 0 7 10 12 10h4"/>
            <path d="M17 13l4 4-4 4"/>
            <path d="M3 17h2c2 0 3.5-2 5-4"/>
            <path d="M14 7c1-1 2-2 3-2h4"/>
            <path d="M17 1l4 4-4 4"/>
        </svg>`;
}
if (modeRepetition === "titre") {
    boutonRepetition.classList.add("actif");
    boutonRepetition.title = "Répéter le titre";
    boutonRepetition.innerHTML = `<svg viewBox="0 0 24 24" class="icone-commande"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/><text x="12" y="15" text-anchor="middle">1</text></svg>`;
} else if (modeRepetition === "liste") {
    boutonRepetition.classList.add("repetition-liste");
    boutonRepetition.title = "Répéter l'album";
    boutonRepetition.innerHTML = `<svg viewBox="0 0 24 24" class="icone-commande"><path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/></svg>`;
}


/* =========================
   FIN DU MORCEAU
   ========================= */

// Le gestionnaire de fin reste actif lorsque l'écran change : il permet
// à l'album de continuer à enchaîner les titres depuis le mini-lecteur.
// Il est remplacé proprement si l'utilisateur rouvre un autre écran album.
if (audio._gui7laumEndedHandler) {
    audio.removeEventListener("ended", audio._gui7laumEndedHandler);
}
audio._gui7laumEndedHandler = () => {
    try {
        if (idAlbum) {
            localStorage.setItem("dernierMorceau_" + idAlbum, String(morceauActuel));
            localStorage.setItem("dernierePosition_" + idAlbum, "0");
        }
    } catch (erreur) {
        console.warn("Impossible de sauvegarder la fin du morceau :", erreur);
    }

    if (modeRepetition === "titre") {
        audio.currentTime = 0;
        audio.play();
        return;
    }

    jouerSuivant();
};
audio.addEventListener("ended", audio._gui7laumEndedHandler);


/* =========================
   PROGRESSION
   ========================= */

audio.addEventListener("timeupdate", () => {
    mettreAJourProgression();
    sauvegarderProgression();
}, { signal: audioListenersController.signal });

window.addEventListener("pagehide", () => {
    sauvegarderProgression();
    audioListenersController.abort();
}, { once: true });


function mettreAJourProgression() {

    if (!audio.duration) {
        return;
    }

    const pourcentage =
        (audio.currentTime /
            audio.duration) * 100;

    progression.style.width =
        pourcentage + "%";

    tempsActuel.textContent =
        formaterTemps(
            audio.currentTime
        );

    dureeTotale.textContent =
        formaterTemps(
            audio.duration
        );
}


function formaterTemps(secondes) {

    if (
        !secondes ||
        isNaN(secondes)
    ) {
        return "0:00";
    }

    const minutes =
        Math.floor(
            secondes / 60
        );

    const secondesRestantes =
        Math.floor(
            secondes % 60
        )
            .toString()
            .padStart(2, "0");

    return `${minutes}:${secondesRestantes}`;
}


/* =========================
   CLIC SUR LA BARRE
   ========================= */

barreProgression.addEventListener(
    "click",
    event => {

        if (!audio.duration) {
            return;
        }

        const rectangle =
            barreProgression
                .getBoundingClientRect();

        const position =
            (
                event.clientX -
                rectangle.left
            ) /
            rectangle.width;

        audio.currentTime =
            position *
            audio.duration;
    }
);


/* =========================
   VOLUME
   ========================= */

volume.addEventListener(
    "input",
    () => {

        audio.volume =
            volume.value;

        if (audio.volume > 0) {
            boutonMuet.textContent =
                "🔊";
        }
    }
);


/* =========================
   MUET
   ========================= */

boutonMuet.addEventListener(
    "click",
    () => {

        if (audio.muted) {

            audio.muted = false;

            audio.volume =
                volumeAvantMuet;

            volume.value =
                volumeAvantMuet;

            boutonMuet.textContent =
                "🔊";

        } else {

            volumeAvantMuet =
                audio.volume;

            audio.muted = true;

            volume.value = 0;

            boutonMuet.textContent =
                "🔇";
        }
    }
);


/* =========================
   CLIC SUR LE DISQUE
   ========================= */

const disque =
    document.querySelector(".disque");

disque.addEventListener(
    "click",
    () => {

        if (morceauActuel === -1) {

            const premierDisponible =
                album.morceaux.findIndex(
                    morceau =>
                        estDisponible(morceau)
                );

            if (premierDisponible !== -1) {
                jouerMorceau(
                    premierDisponible
                );
            }

            return;
        }

        if (audio.paused) {
            audio.play();
        } else {
            audio.pause();
        }
    }
);


/* =========================
   ETAT LECTURE / PAUSE
   ========================= */

audio.addEventListener(
    "play",
    () => {

        boutonLecturePause.textContent =
            "⏸";

        boutonLecturePause.title =
            "Pause";

        rotationEnCours = true;

        if (!animationDisque) {

            animationDisque =
                requestAnimationFrame(
                    animerDisque
                );
        }
    },
    { signal: audioListenersController.signal }
);


audio.addEventListener(
    "pause",
    () => {

        boutonLecturePause.textContent =
            "▶";

        boutonLecturePause.title =
            "Lecture";

        rotationEnCours = false;
    },
    { signal: audioListenersController.signal }
);


/* =========================
   DUREE DU MORCEAU
   ========================= */

audio.addEventListener(
    "loadedmetadata",
    () => {

        dureeTotale.textContent =
            formaterTemps(
                audio.duration
            );
    },
    { signal: audioListenersController.signal }
);


async function chargerDureesDesMorceaux() {

    const lignes =
        document.querySelectorAll(
            ".morceau.disponible"
        );

    album.morceaux.forEach(
        async (morceau, index) => {

            if (!estDisponible(morceau)) {
                return;
            }

            const ligne =
                lignes[
                    album.morceaux
                        .slice(
                            0,
                            index + 1
                        )
                        .filter(
                            m =>
                                estDisponible(m)
                        )
                        .length - 1
                ];

            if (!ligne) {
                return;
            }

            const fichierEnCache =
                await obtenirAudioEnCache(morceau);

            const audioTemporaire =
                new Audio();

            if (fichierEnCache) {

                const blob =
                    await fichierEnCache.blob();

                const urlLocale =
                    URL.createObjectURL(
                        blob
                    );

                audioTemporaire.src =
                    urlLocale;

                audioTemporaire.addEventListener(
                    "loadedmetadata",
                    () => {

                        const duree =
                            ligne.querySelector(
                                ".duree-morceau"
                            );

                        if (duree) {

                            duree.textContent =
                                formaterTemps(
                                    audioTemporaire.duration
                                );
                        }

                        URL.revokeObjectURL(
                            urlLocale
                        );
                    }
                );

            } else {

                audioTemporaire.src =
                    morceau.fichier;

                audioTemporaire.addEventListener(
                    "loadedmetadata",
                    () => {

                        const duree =
                            ligne.querySelector(
                                ".duree-morceau"
                            );

                        if (duree) {

                            duree.textContent =
                                formaterTemps(
                                    audioTemporaire.duration
                                );
                        }
                    }
                );
            }
        }
    );
}

/* =========================
   PAROLES
   ========================= */

const fenetreParoles =
    document.getElementById(
        "fenetre-paroles"
    );

const titreParoles =
    document.getElementById(
        "titre-paroles"
    );

const texteParoles =
    document.getElementById(
        "texte-paroles"
    );

const fermerParoles =
    document.getElementById(
        "fermer-paroles"
    );


boutonParolesActuelles.addEventListener(
    "click",
    async () => {

        const index =
            morceauActuel;

        if (index === -1) {
            return;
        }

        const morceau =
            album.morceaux[index];

        const suffixe = album.suffixeParoles || "";
const nomFichier = morceau.titre.replace(/[?]/g, "").trim() + suffixe;

const cheminBrut = morceau.fichierParoles ||
    `paroles/${idArtiste}/${album.titre}/${String(index + 1).padStart(2, "0")} - ${nomFichier}.txt`;

const chemin = cheminBrut
    .split("/")
    .map(partie => encodeURIComponent(partie))
    .join("/");

        try {

            const reponse =
                await fetch(chemin);

            if (!reponse.ok) {

                throw new Error(
                    "Fichier de paroles introuvable"
                );
            }

            const paroles =
                await reponse.text();

            titreParoles.textContent =
                morceau.titre;

            texteParoles.textContent =
                paroles;

            fenetreParoles.classList.add(
                "ouverte"
            );

        } catch (erreur) {

            console.error(erreur);

            texteParoles.textContent =
                "Impossible de charger les paroles.";

            fenetreParoles.classList.add(
                "ouverte"
            );
        }
    }
);


fermerParoles.addEventListener(
    "click",
    () => {

        fenetreParoles.classList.remove(
            "ouverte"
        );
    }
);


fenetreParoles.addEventListener(
    "click",
    event => {

        if (
            event.target ===
            fenetreParoles
        ) {

            fenetreParoles.classList.remove(
                "ouverte"
            );
        }
    }
);

/* =========================
   PARTAGE
   ========================= */

if (boutonPartager) {

    boutonPartager.addEventListener(
        "click",
        async () => {

            const urlPartage = new URL(window.location.href);
            urlPartage.hash = "";
            ["fbclid", "gclid", "mc_cid", "mc_eid"].forEach(parametre =>
                urlPartage.searchParams.delete(parametre)
            );

            let titre = album.titre;
            let texte = `Écoute "${album.titre}" par ${artiste.nom}`;

            if (
                morceauActuel >= 0 &&
                album.morceaux[morceauActuel]
            ) {

                const morceau =
                    album.morceaux[morceauActuel];

                urlPartage.searchParams.set(
                    "morceau",
                    morceauActuel
                );

                titre = morceau.titre;

                texte =
                    `Écoute "${morceau.titre}" par ${artiste.nom}`;

            } else {

                urlPartage.searchParams.delete(
                    "morceau"
                );

            }

            const url = urlPartage.href;

            if (navigator.share) {

                try {

                    await navigator.share({
                        title: titre,
                        text: texte,
                        url: url
                    });

                } catch (erreur) {

                    if (erreur.name !== "AbortError") {

                        console.error(
                            "Erreur lors du partage :",
                            erreur
                        );

                    }
                }

            } else {

                try {

                    await navigator.clipboard.writeText(url);

                    alert(
                        "Lien copié dans le presse-papiers."
                    );

                } catch (erreur) {

                    console.error(
                        "Impossible de copier le lien :",
                        erreur
                    );

                }

            }

        }
    );

}

/* =========================
   PARTAGE DE L'ALBUM
   ========================= */

const boutonPartagerAlbum =
    document.getElementById("partager-album");

if (boutonPartagerAlbum) {

    boutonPartagerAlbum.addEventListener(
        "click",
        async (event) => {

            event.preventDefault();

            const urlPartage = new URL(window.location.href);
            urlPartage.hash = "";
            ["fbclid", "gclid", "mc_cid", "mc_eid"].forEach(parametre =>
                urlPartage.searchParams.delete(parametre)
            );
            urlPartage.searchParams.delete("morceau");
            urlPartage.searchParams.set("navigation", "partage");

            const url = urlPartage.href;

            const titre = album.titre;

            const texte =
                `Écoute l'album "${album.titre}" par ${artiste.nom}`;

            if (navigator.share) {

                try {

                    await navigator.share({
                        title: titre,
                        text: texte,
                        url: url
                    });

                } catch (erreur) {

                    if (erreur.name !== "AbortError") {
                        console.error(
                            "Erreur lors du partage de l'album :",
                            erreur
                        );
                    }
                }

            } else {

                try {

                    await navigator.clipboard.writeText(url);

                    alert(
                        "Lien de l'album copié dans le presse-papiers."
                    );

                } catch (erreur) {

                    console.error(
                        "Impossible de copier le lien de l'album :",
                        erreur
                    );
                }
            }
        }
    );
}

/* =========================
   BOUTON ALBUM
   ========================= */

if (boutonTelechargerAlbum) {

    boutonTelechargerAlbum.addEventListener(
        "click",
        telechargerAlbum
    );
}


/* =========================
   INITIALISATION
   ========================= */

async function chargerMorceauSansLecture(index, positionInitiale = 0) {
    const morceau = album.morceaux[index];
    if (!estDisponible(morceau)) return false;

    morceauActuel = index;
    synchroniserPositionAleatoire(index, true);
    morceauActuelElement.textContent = morceau.titre;
    boutonParolesActuelles.dataset.index = index;

    // Si le morceau est déjà chargé dans le lecteur global, ne pas le
    // recharger : sa lecture et sa position doivent rester intactes.
    if (audio.dataset.albumId === idAlbum &&
        audio.dataset.trackIndex === String(index) && audio.src) {
        publierEtatMiniLecteur(index);
        mettreAJourSelection();
        mettreAJourProgression();
        return true;
    }

    try {
        const fichierEnCache = await obtenirAudioEnCache(morceau);
        if (!navigator.onLine && !fichierEnCache) {
            mettreAJourSelection();
            return true;
        }

        if (fichierEnCache) {
            if (audio._urlLocale) URL.revokeObjectURL(audio._urlLocale);
            audio._urlLocale = URL.createObjectURL(await fichierEnCache.blob());
            audio.src = audio._urlLocale;
        } else {
            audio.src = morceau.fichier;
        }
        audio.dataset.albumId = idAlbum;
        audio.dataset.trackIndex = String(index);
        audio.dataset.artistId = idArtiste;
        publierEtatMiniLecteur(index);

        if (positionInitiale > 0) {
            const restaurerPosition = () => {
                if (morceauActuel !== index || !Number.isFinite(positionInitiale)) return;
                const limite = Number.isFinite(audio.duration) && audio.duration > 0
                    ? Math.max(0, audio.duration - 0.5)
                    : positionInitiale;
                audio.currentTime = Math.min(positionInitiale, limite);
                mettreAJourProgression();
                sauvegarderProgression();
            };

            audio.addEventListener("loadedmetadata", restaurerPosition, {
                once: true,
                signal: audioListenersController.signal
            });
            audio.load();
            if (audio.readyState >= 1) restaurerPosition();
        } else {
            audio.load();
        }

        mettreAJourSelection();
        return true;
    } catch (erreur) {
        console.warn("Impossible de préparer le morceau au démarrage :", erreur);
        mettreAJourSelection();
        return false;
    }
}

async function initialiserLecteur() {
    await afficherMorceaux();
    chargerDureesDesMorceaux();

    const indexMorceau = parametres.get("morceau");
    if (indexMorceau !== null) {
        const index = Number(indexMorceau);
        if (
            Number.isInteger(index) &&
            index >= 0 &&
            index < album.morceaux.length &&
            estDisponible(album.morceaux[index])
        ) {
            // Un lien de partage sélectionne le titre sans lancer la lecture automatiquement.
            let positionEnregistree = 0;
            try {
                const valeur = Number(localStorage.getItem("dernierePosition_" + idAlbum));
                if (Number.isFinite(valeur) && valeur > 0) positionEnregistree = valeur;
            } catch (_) {}
            await chargerMorceauSansLecture(index, positionEnregistree);
            const action = parametres.get("miniAction");
            if (action === "play") audio.play().catch(erreur => console.warn("Lecture impossible :", erreur));
            else if (action === "next") setTimeout(() => jouerSuivant(), 0);
            else if (action === "previous") setTimeout(() => boutonPrecedent.click(), 0);
            return;
        }
    }

    // En consultant un autre album, on ne remplace jamais le morceau global
    // déjà chargé : la navigation ne doit pas interrompre l'écoute.
    if (audio.src && audio.dataset.albumId && audio.dataset.albumId !== idAlbum) {
        const action = parametres.get("miniAction");
        if (action) {
            const indexCourant = Number(audio.dataset.trackIndex);
            if (Number.isInteger(indexCourant) && indexCourant >= 0 && indexCourant < album.morceaux.length) {
                morceauActuel = indexCourant;
                setTimeout(() => action === "next" ? jouerSuivant() : boutonPrecedent.click(), 0);
            }
        }
        return;
    }

    let indexReprise = -1;
    let positionReprise = 0;
    try {
        const morceauSauvegarde = localStorage.getItem("dernierMorceau_" + idAlbum);
        const positionSauvegardee = localStorage.getItem("dernierePosition_" + idAlbum);
        if (morceauSauvegarde !== null) {
            const index = Number(morceauSauvegarde);
            if (
                Number.isInteger(index) &&
                index >= 0 &&
                index < album.morceaux.length &&
                estDisponible(album.morceaux[index])
            ) {
                indexReprise = index;
                const position = Number(positionSauvegardee);
                positionReprise = Number.isFinite(position) && position > 0 ? position : 0;
            }
        }
    } catch (erreur) {
        console.warn("Impossible de lire la progression sauvegardée :", erreur);
    }

    if (indexReprise === -1) {
        indexReprise = album.morceaux.findIndex(morceau => estDisponible(morceau));
    }

    if (indexReprise !== -1) {
        await chargerMorceauSansLecture(indexReprise, positionReprise);
        const action = parametres.get("miniAction");
        if (action === "play") audio.play().catch(erreur => console.warn("Lecture impossible :", erreur));
        else if (action === "next") setTimeout(() => jouerSuivant(), 0);
        else if (action === "previous") setTimeout(() => boutonPrecedent.click(), 0);
    }
}

initialiserLecteur();