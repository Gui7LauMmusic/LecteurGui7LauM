function creerMorceaux(options) {
    const {
        titres, dossierMusique, dossierParoles, suffixeAudio = "",
        suffixeParoles = "", disponibilites = [], dates = [],
        nomsAudio = [], nomsParoles = [], ancienDossierMusique = ""
    } = options;

    return titres.map((titre, index) => {
        const numero = String(index + 1).padStart(2, "0");
        const nomAudio = nomsAudio[index] || `${numero} - ${titre}${suffixeAudio}.mp3`;
        const nomParoles = nomsParoles[index] || `${numero} - ${titre.replace(/[?]/g, "").trim()}${suffixeParoles}.txt`;
        const morceau = {
            titre,
            disponible: disponibilites[index] !== undefined ? disponibilites[index] : true,
            fichier: `${dossierMusique}/${nomAudio}`,
            fichierParoles: `${dossierParoles}/${nomParoles}`
        };

        if (dates[index]) morceau.date = dates[index];
        if (ancienDossierMusique) {
            morceau.ancienFichier = `${ancienDossierMusique}/${nomAudio}`;
        }
        return morceau;
    });
}

const artistes = {
    "gui7laum": {
        nom: "Gui7LauM",
        photo: "images/artistes/gui7laum/Profil.png",
        biographie: "La biographie de Gui7LauM sera ajoutée ici.",
        albums: [],
        singles: [],
        lives: [],
        concerts: []
    },

    "gui7laum-ia": {
        nom: "Gui7LauM IA",
        photo: "images/artistes/gui7laum-ia/Profil.png",
        biographie: "La présentation de Gui7LauM IA sera ajoutée ici.",

        albums: [
            // EP 1 — Elle e(s)t moi
            {
                id: "elle-est-moi",
                epId: "elle-est-moi",
                titre: "Elle e(s)t moi",
                version: "Version studio",
                suffixeParoles: "",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi.png",
                morceaux: creerMorceaux({
                    titres: [
                        "Viens", "Les amoureux", "Pourquoi pas nous", "Elle e(s)t moi",
                        "Heart song", "On était pas fait pour être ensemble", "Encore ?"
                    ],
                    dossierMusique: "musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi",
                    dossierParoles: "paroles/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi",
                    ancienDossierMusique: "musique/gui7laum-ia/Elle e(s)t moi",
                    nomsAudio: [
                        "01 - Viens.mp3", "02 - Les amoureux.mp3", "03 - Pourquoi pas nous.mp3",
                        "04 - Elle e(s)t moi.mp3", "05 - Heart song.mp3",
                        "06 - On était pas fait pour être ensemble.mp3", "07 - Encore.mp3"
                    ],
                    nomsParoles: [
                        "01 - Viens.txt", "02 - Les amoureux.txt", "03 - Pourquoi pas nous.txt",
                        "04 - Elle e(s)t moi.txt", "05 - Heart song.txt",
                        "06 - On était pas fait pour être ensemble.txt", "07 - Encore.txt"
                    ],
                    disponibilites: [true, true, true, true, true, false, false],
                    dates: [null, null, null, null, null, "2026-10-11", "2026-10-25"]
                })
            },
            {
                id: "elle-est-moi-acoustique",
                epId: "elle-est-moi",
                titre: "Elle e(s)t moi (version acoustique)",
                version: "Version acoustique",
                suffixeParoles: " (version acoustique)",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (version acoustique).png",
                morceaux: creerMorceaux({
                    titres: [
                        "Viens", "Les amoureux", "Pourquoi pas nous", "Elle e(s)t moi",
                        "Heart song", "On était pas fait pour être ensemble", "Encore ?"
                    ],
                    dossierMusique: "musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (version acoustique)",
                    dossierParoles: "paroles/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (version acoustique)",
                    ancienDossierMusique: "musique/gui7laum-ia/Elle e(s)t moi (version acoustique)",
                    suffixeAudio: " (version acoustique)",
                    suffixeParoles: " (version acoustique)",
                    nomsAudio: [
                        "01 - Viens (version acoustique).mp3",
                        "02 - Les amoureux (version acoustique).mp3",
                        "03 - Pourquoi pas nous (version acoustique).mp3",
                        "04 - Elle e(s)t moi (version acoustique).mp3",
                        "05 - Heart song (version acoustique).mp3",
                        "06 - On était pas fait pour être ensemble (version acoustique).mp3",
                        "07 - Encore (version acoustique).mp3"
                    ],
                    nomsParoles: [
                        "01 - Viens (version acoustique).txt",
                        "02 - Les amoureux (version acoustique).txt",
                        "03 - Pourquoi pas nous (version acoustique).txt",
                        "04 - Elle e(s)t moi (version acoustique).txt",
                        "05 - Heart song (version acoustique).txt",
                        "06 - On était pas fait pour être ensemble (version acoustique).txt",
                        "07 - Encore (version acoustique).txt"
                    ],
                    disponibilites: [true, true, true, true, false, false, false],
                    dates: [null, null, null, null, "2026-09-24", "2026-10-15", "2026-10-29"]
                })
            },
            {
                id: "elle-est-moi-piano-voix",
                epId: "elle-est-moi",
                titre: "Elle e(s)t moi (Piano-voix)",
                version: "Version piano-voix",
                suffixeParoles: " (Piano-voix)",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (Piano-Voix).png",
                morceaux: creerMorceaux({
                    titres: [
                        "Viens", "Les amoureux", "Pourquoi pas nous", "Elle e(s)t moi",
                        "Heart song", "On était pas fait pour être ensemble", "Encore ?"
                    ],
                    dossierMusique: "musique/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (Piano-voix)",
                    dossierParoles: "paroles/gui7laum-ia/01 - Elle e(s)t moi/Elle e(s)t moi (Piano-voix)",
                    ancienDossierMusique: "musique/gui7laum-ia/Elle e(s)t moi (Piano-voix)",
                    suffixeAudio: " (Piano-voix)",
                    suffixeParoles: " (Piano-voix)",
                    nomsAudio: [
                        "01 - Viens (Piano-voix).mp3",
                        "02 - Les amoureux (Piano-voix).mp3",
                        "03 - Pourquoi pas nous (Piano-voix).mp3",
                        "04 - Elle e(s)t moi (Piano-voix).mp3",
                        "05 - Heart song (Piano-voix).mp3",
                        "06 - On était pas fait pour être ensemble (Piano-voix).mp3",
                        "07 - Encore (Piano-voix).mp3"
                    ],
                    nomsParoles: [
                        "01 - Viens (Piano-voix).txt",
                        "02 - Les amoureux (Piano-voix).txt",
                        "03 - Pourquoi pas nous (Piano-voix).txt",
                        "04 - Elle e(s)t moi (Piano-voix).txt",
                        "05 - Heart song (Piano-voix).txt",
                        "06 - On était pas fait pour être ensemble (Piano-voix).txt",
                        "07 - Encore (Piano-voix).txt"
                    ],
                    disponibilites: [true, false, false, false, false, false, false],
                    dates: [null, "2026-11-22", "2026-11-29", "2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"]
                })
            },

            // EP 2 — On est bien comme on est
            {
                id: "on-est-bien-comme-on-est",
                epId: "on-est-bien-comme-on-est",
                titre: "On est bien comme on est",
                version: "Version originale",
                suffixeParoles: "",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est.png",
                morceaux: creerMorceaux({
                    titres: [
                        "Dans ma tête", "Ça me fait mal", "Lonely heart",
                        "On est bien comme on est", "Manège", "On danse", "On s'en balance"
                    ],
                    dossierMusique: "musique/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est",
                    dossierParoles: "paroles/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est",
                    nomsParoles: [
                        "01 - Dans ma tête.txt", "02 - Ca me fait mal.txt", "03 - Lonely heart.txt",
                        "04 - On est bien comme on est.txt", "05 - Manège.txt",
                        "06 - On danse.txt", "07 - On s'en balance.txt"
                    ],
                    // EP non dévoilé : aucun titre n'est publié tant qu'une date n'est pas renseignée.
                    // Pour programmer une sortie, saisir la date au format "AAAA-MM-JJ" dans dates.
                    disponibilites: [false, false, false, false, false, false, false],
                    dates: [null, null, null, null, null, null, null]
                })
            },
            {
                id: "on-est-bien-comme-on-est-acoustique",
                epId: "on-est-bien-comme-on-est",
                titre: "On est bien comme on est (version acoustique)",
                version: "Version acoustique",
                suffixeParoles: " (version acoustique)",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (version acoustique).png",
                pochetteAvenir: true,
                morceaux: creerMorceaux({
                    titres: [
                        "Dans ma tête", "Ça me fait mal", "Lonely heart",
                        "On est bien comme on est", "Manège", "On danse", "On s'en balance"
                    ],
                    dossierMusique: "musique/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (version acoustique)",
                    dossierParoles: "paroles/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (version acoustique)",
                    suffixeAudio: " (version acoustique)",
                    suffixeParoles: " (version acoustique)",
                    nomsAudio: [
                        "01 - Dans ma tête (version acoustique).mp3",
                        "02 - Ça me fait mal (version acoustique).mp3",
                        "03 - Lonely heart (version acoustique).mp3",
                        "04 - On est bien comme on est (version acoustique).mp3",
                        "05 - Manège (version acoustique).mp3",
                        "06 - On danse (version acoustique).mp3",
                        "07 - On s'en balance (version acoustique).mp3"
                    ],
                    nomsParoles: [
                        "01 - Dans ma tête (version acoustique).txt",
                        "02 - Ca me fait mal (version acoustique).txt",
                        "03 - Lonely heart (version acoustique).txt",
                        "04 - On est bien comme on est (version acoustique).txt",
                        "05 - Manège (version acoustique).txt",
                        "06 - On danse (version acoustique).txt",
                        "07 - On s'en balance (version acoustique).txt"
                    ],
                    // EP non dévoilé : aucun titre n'est publié tant qu'une date n'est pas renseignée.
                    // Pour programmer une sortie, saisir la date au format "AAAA-MM-JJ" dans dates.
                    disponibilites: [false, false, false, false, false, false, false],
                    dates: [null, null, null, null, null, null, null]
                })
            },
            {
                id: "on-est-bien-comme-on-est-piano-voix",
                epId: "on-est-bien-comme-on-est",
                titre: "On est bien comme on est (Piano-voix)",
                version: "Version piano-voix",
                suffixeParoles: " (Piano-voix)",
                annee: "2026",
                pochette: "images/pochettes/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (Piano-voix).png",
                pochetteAvenir: true,
                morceaux: creerMorceaux({
                    titres: [
                        "Dans ma tête", "Ça me fait mal", "Lonely heart",
                        "On est bien comme on est", "Manège", "On danse", "On s'en balance"
                    ],
                    dossierMusique: "musique/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (Piano-voix)",
                    dossierParoles: "paroles/gui7laum-ia/02 - On est bien comme on est/On est bien comme on est (Piano-voix)",
                    suffixeAudio: " (Piano-voix)",
                    suffixeParoles: " (Piano-voix)",
                    nomsAudio: [
                        "01 - Dans ma tête (Piano-voix).mp3",
                        "02 - Ça me fait mal (Piano-voix).mp3",
                        "03 - Lonely heart (Piano-voix).mp3",
                        "04 - On est bien comme on est (Piano-voix)mp3.mp3",
                        "05 - Manège (Piano-voix).mp3",
                        "06 - On danse (Piano-voix).mp3",
                        "07 - On s'en balance (Piano-voix).mp3"
                    ],
                    nomsParoles: [
                        "01 - Dans ma tête (Piano-voix).txt",
                        "02 - Ca me fait mal (Piano-voix).txt",
                        "03 - Lonely heart (Piano-voix).txt",
                        "04 - On est bien comme on est (Piano-voix).txt",
                        "05 - Manège (Piano-voix).txt",
                        "06 - On danse (Piano-voix).txt",
                        "07 - On s'en balance (Piano-voix).txt"
                    ],
                    // EP non dévoilé : aucun titre n'est publié tant qu'une date n'est pas renseignée.
                    // Pour programmer une sortie, saisir la date au format "AAAA-MM-JJ" dans dates.
                    disponibilites: [false, false, false, false, false, false, false],
                    dates: [null, null, null, null, null, null, null]
                })
            }
        ],

        singles: [],
        lives: [],
        concerts: []
    }
};
