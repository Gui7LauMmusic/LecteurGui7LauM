# Notifications push Gui7LauM

Cette première version ajoute au lecteur :
- un bouton d'abonnement aux nouveautés ;
- la réception et l'ouverture des notifications depuis le service worker ;
- une page privée d'administration (`admin-notifications.html`) ;
- l'envoi immédiat et la programmation d'annonces ;
- la préparation d'une notification de sortie à partir des dates déjà présentes dans `js/artistes.js` ;
- le traitement automatique des envois programmés par Supabase Cron.

## Important avant publication

Le code du site peut être publié sur GitHub, mais les notifications ne fonctionneront réellement qu'après la configuration Supabase décrite ci-dessous. Ne publie jamais de clé privée VAPID, de clé `service_role` ou de jeton administrateur dans les fichiers du site.

Le cache audio garde volontairement son nom `gui7laum-audio-v1`. Le cache du site passe de `gui7laum-v11` à `gui7laum-v12`.

## 1. Créer les clés VAPID

1. Publier le ZIP sur GitHub Pages.
2. Ouvrir dans le navigateur : `https://gui7laummusic.github.io/LecteurGui7LauM/tools/generer-cles-vapid.html`
3. Cliquer sur « Générer une nouvelle paire de clés ».
4. Copier le JSON complet des clés VAPID : il servira pour le secret Supabase `VAPID_KEYS`.
5. Garder une copie sûre des clés. Ne pas générer une nouvelle paire à chaque déploiement.

La clé publique sera fournie automatiquement au lecteur par l'Edge Function : tu n'auras pas à modifier le code du site après la génération.

## 2. Créer les tables Supabase

1. Ouvrir le projet Supabase existant.
2. Aller dans **SQL Editor**.
3. Exécuter le fichier `supabase/migrations/20261206_notifications.sql` une seule fois.
4. Le déclenchement automatique sera activé séparément, après le déploiement des Edge Functions.

La migration crée deux tables :
- `push_subscriptions` : les abonnements des appareils ;
- `push_notifications` : les annonces et leurs statuts.

Aucune lecture/écriture directe de ces tables n'est accordée aux visiteurs.

## 3. Ajouter les secrets des Edge Functions

Dans Supabase, ouvrir **Edge Functions > Secrets** et ajouter :

| Nom | Valeur |
|---|---|
| `VAPID_KEYS` | Le JSON complet généré à l'étape 1 |
| `VAPID_SUBJECT` | Une adresse de contact au format `mailto:adresse@exemple.fr` |
| `NOTIFICATIONS_ADMIN_TOKEN` | Un long mot de passe aléatoire choisi par toi |
| `NOTIFICATIONS_CRON_SECRET` | Le même secret que celui placé dans Vault pour `gui7laum_cron_secret` |
| `SITE_ORIGIN` | `https://gui7laummusic.github.io` |
| `SITE_BASE_URL` | `https://gui7laummusic.github.io/LecteurGui7LauM/` |

Supabase fournit déjà `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` aux Edge Functions hébergées. Ne copie pas la clé service role dans le site.

## 4. Déployer les Edge Functions

Déployer les trois dossiers de fonctions présents dans `supabase/functions` :
- `push-subscribe`
- `notifications-admin`
- `notifications-worker`

Le fichier `supabase/config.toml` désactive la vérification JWT de la passerelle pour ces fonctions. Elles appliquent leurs propres contrôles : origine du site pour l'abonnement et jeton secret pour l'administration/le cron.

Avec la CLI Supabase, depuis la racine du projet :
```bash
supabase login
supabase link --project-ref xjtcrzletifayguttjvh
supabase functions deploy push-subscribe --no-verify-jwt
supabase functions deploy notifications-admin --no-verify-jwt
supabase functions deploy notifications-worker --no-verify-jwt
```

## 5. Activer le déclenchement automatique

Après avoir ajouté les secrets et déployé les trois fonctions :

1. Ouvre `supabase/schedule_notifications.sql`.
2. Remplace `REMPLACER_PAR_LE_MEME_SECRET_QUE_NOTIFICATIONS_CRON_SECRET` par exactement la valeur du secret `NOTIFICATIONS_CRON_SECRET`.
3. Exécute tout ce fichier une seule fois.

Supabase vérifiera ensuite les envois programmés chaque minute, même si ton ordinateur est éteint.

## 6. Utiliser l'administration

Après le déploiement et la configuration :
1. Ouvrir `https://gui7laummusic.github.io/LecteurGui7LauM/admin-notifications.html`.
2. Saisir le secret `NOTIFICATIONS_ADMIN_TOKEN`.
3. Choisir une annonce manuelle, une mise à jour ou une sortie.
4. Pour une sortie, sélectionner un morceau : la page reprend sa date de `artistes.js` et propose 18 h comme heure par défaut. Vérifier/modifier l'heure avant de programmer.
5. Choisir « Envoyer maintenant » ou « Programmer l'envoi ».

Le cron Supabase vérifie les notifications à envoyer chaque minute. L'ordinateur personnel n'a pas besoin de rester allumé.

## 7. Abonnement des auditeurs

Le bouton « Recevoir les nouveautés » apparaît sur l'accueil et sur la page du lecteur. Chaque personne doit accepter explicitement les notifications. Le bouton permet aussi de se désabonner.

Sur iPhone/iPad, les notifications web push sont réservées aux applications web ajoutées à l'écran d'accueil sur iOS/iPadOS 16.4 ou ultérieur. Sur les autres appareils, le support dépend du navigateur.

## Notes de sécurité

- `js/notifications-config.js` ne contient que la clé publishable Supabase, qui est destinée au navigateur. La clé publique VAPID est récupérée depuis l'Edge Function.
- La clé privée VAPID, la clé service role et les jetons admin/cron restent dans Supabase.
- La page d'administration n'est pas référencée dans la navigation publique, et toute action est vérifiée côté serveur.
- Les notifications programmées sont conservées dans Supabase ; elles ne dépendent pas du fait que le navigateur soit ouvert.
