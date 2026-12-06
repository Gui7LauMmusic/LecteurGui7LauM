-- Activer les extensions nécessaires au déclenchement automatique.
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- AVANT d'exécuter la partie ci-dessous :
-- 1) Dans Supabase > Edge Functions > Secrets, définir NOTIFICATIONS_CRON_SECRET.
-- 2) Remplacer le texte ci-dessous par exactement la même valeur.
-- 3) Exécuter le bloc pour enregistrer l'URL et le secret dans Vault.
select vault.create_secret(
    'https://xjtcrzletifayguttjvh.supabase.co',
    'gui7laum_project_url'
);

select vault.create_secret(
    'REMPLACER_PAR_LE_MEME_SECRET_QUE_NOTIFICATIONS_CRON_SECRET',
    'gui7laum_cron_secret'
);

-- Le worker vérifie les échéances chaque minute.
select cron.schedule(
    'gui7laum-notifications-every-minute',
    '* * * * *',
    $$
    select net.http_post(
        url := (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'gui7laum_project_url'
        ) || '/functions/v1/notifications-worker',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', 'sb_publishable_eMENMP-lYFHy1JykmbAy8w_tkTrYlC2',
            'x-cron-secret', (
                select decrypted_secret
                from vault.decrypted_secrets
                where name = 'gui7laum_cron_secret'
            )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 10000
    );
    $$
);
