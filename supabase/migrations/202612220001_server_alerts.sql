-- v0.31.0 server alerts (beta setup). Apply manually in Supabase
-- SQL editor after Founder approval. RLS: users see only own rows;
-- the evaluate-alerts Edge Function uses service_role (server-only,
-- never in client/repo) and bypasses RLS.
create table if not exists public.server_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_alert_id text not null,
  symbol text not null check (symbol ~ '^[A-Z0-9]{2,20}USDT?$'),
  condition text not null check (condition in ('above','below')),
  threshold numeric not null check (threshold > 0),
  status text not null default 'active'
    check (status in ('active','triggered','expired','cancelled')),
  last_price numeric,
  triggered_at timestamptz,
  trigger_price numeric,
  expires_at timestamptz not null default now() + interval '30 days',
  created_at timestamptz not null default now(),
  unique (user_id, client_alert_id),
  check (expires_at <= created_at + interval '31 days')
);
create index if not exists server_alerts_active_idx
  on public.server_alerts (status, symbol) where status = 'active';

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  locale text not null default 'en' check (locale in ('en','ar')),
  created_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions (user_id);

-- Daily push counter for the 20/user/day cap (Edge Function writes).
create table if not exists public.push_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  alert_id uuid references public.server_alerts(id) on delete set null,
  sent_at timestamptz not null default now()
);
create index if not exists push_log_user_day_idx
  on public.push_log (user_id, sent_at);

alter table public.server_alerts enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_log enable row level security;

drop policy if exists own_alerts on public.server_alerts;
create policy own_alerts on public.server_alerts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists own_subs on public.push_subscriptions;
create policy own_subs on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists own_push_log on public.push_log;
create policy own_push_log on public.push_log
  for select using (auth.uid() = user_id);

-- Cap: max 10 active server alerts per user, enforced in DB too.
create or replace function public.enforce_server_alert_cap()
returns trigger language plpgsql as $$
begin
  if new.status = 'active' and (
    select count(*) from public.server_alerts
    where user_id = new.user_id and status = 'active'
      and client_alert_id <> new.client_alert_id
  ) >= 10 then
    raise exception 'server alert cap: max 10 active per user';
  end if;
  return new;
end $$;
drop trigger if exists server_alert_cap on public.server_alerts;
create trigger server_alert_cap
  before insert or update on public.server_alerts
  for each row execute function public.enforce_server_alert_cap();
