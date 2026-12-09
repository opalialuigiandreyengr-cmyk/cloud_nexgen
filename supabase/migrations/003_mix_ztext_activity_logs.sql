-- Add product_mix, category_mix, latest_z_text to daily_summaries
-- and create synced_activity_logs table with RLS.

alter table public.daily_summaries
  add column if not exists product_mix jsonb not null default '[]'::jsonb,
  add column if not exists category_mix jsonb not null default '[]'::jsonb,
  add column if not exists latest_z_text text null;

create table if not exists public.synced_activity_logs (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references public.organizations(id) on delete cascade,
    store_id uuid not null references public.stores(id) on delete cascade,
    local_log_id integer not null,
    trxn_no text not null default '',
    event_type text not null,
    description text not null default '',
    actor_name text not null default '',
    order_no text not null default '',
    reference_no text not null default '',
    date_range text not null default '',
    details jsonb not null default '{}'::jsonb,
    occurred_at timestamptz not null,
    synced_at timestamptz not null default now(),
    unique (store_id, local_log_id)
);

create index if not exists idx_synced_activity_logs_org_time
  on public.synced_activity_logs(org_id, occurred_at desc);
create index if not exists idx_synced_activity_logs_store_time
  on public.synced_activity_logs(store_id, occurred_at desc);

alter table public.synced_activity_logs enable row level security;

drop policy if exists "org_members_read_synced_activity_logs" on public.synced_activity_logs;
create policy "org_members_read_synced_activity_logs"
    on public.synced_activity_logs for select
    to authenticated
    using (public.user_can_access_store(org_id, store_id));
