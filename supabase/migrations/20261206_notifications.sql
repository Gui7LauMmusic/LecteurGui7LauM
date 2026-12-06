-- Gui7LauM : infrastructure des notifications push.
-- À exécuter une seule fois dans Supabase > SQL Editor.
-- Le cache audio du lecteur n'est pas concerné par cette migration.

create table if not exists public.push_subscriptions (
    id uuid primary key default gen_random_uuid(),
    endpoint text not null unique,
    subscription jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.push_notifications (
    id uuid primary key default gen_random_uuid(),
    type text not null check (type in ('manual', 'update', 'release')),
    title text not null,
    body text not null,
    target_url text not null,
    scheduled_at timestamptz not null,
    status text not null default 'pending'
        check (status in ('pending', 'processing', 'sent', 'failed', 'cancelled')),
    sent_at timestamptz,
    recipient_count integer,
    last_error text,
    created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
alter table public.push_notifications enable row level security;

-- Aucune lecture/écriture directe depuis le navigateur.
-- Les Edge Functions utilisent la clé service_role côté serveur.
revoke all on public.push_subscriptions from anon, authenticated;
revoke all on public.push_notifications from anon, authenticated;
grant all on public.push_subscriptions to service_role;
grant all on public.push_notifications to service_role;

create index if not exists push_notifications_due_idx
    on public.push_notifications (scheduled_at)
    where status = 'pending';

-- Réserve atomiquement les notifications arrivées à échéance.
-- SKIP LOCKED évite que deux exécutions du cron traitent le même envoi.
create or replace function public.claim_due_notifications()
returns setof public.push_notifications
language sql
security definer
set search_path = public
as $$
    update public.push_notifications
    set status = 'processing'
    where id in (
        select id
        from public.push_notifications
        where status = 'pending'
          and scheduled_at <= now()
        order by scheduled_at
        limit 25
        for update skip locked
    )
    returning *;
$$;

revoke all on function public.claim_due_notifications() from public, anon, authenticated;
grant execute on function public.claim_due_notifications() to service_role;
