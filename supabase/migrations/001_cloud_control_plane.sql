-- Nexgen POS — Phase 1: Multi-Tenant Cloud Control Plane Schema & RLS
-- Run this in Supabase SQL Editor (or via `supabase db push`).
-- Safe to re-run: uses IF NOT EXISTS and DROP POLICY IF EXISTS.

create extension if not exists pgcrypto;

-- 1. Organizations (each business / client brand)
create table if not exists public.organizations (
    id uuid primary key default gen_random_uuid(),
    name text not null,
    slug text not null unique,
    status text not null default 'active' check (status in ('active', 'suspended', 'trial')),
    created_at timestamptz not null default now()
);

-- 2. Stores (each branch under an organization)
create table if not exists public.stores (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references public.organizations(id) on delete cascade,
    store_code text not null,
    name text not null,
    timezone text not null default 'Asia/Manila',
    api_key_hash text not null unique,
    api_key_prefix text not null default '',
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    unique (org_id, store_code)
);

create index if not exists idx_stores_org_id on public.stores(org_id);
create index if not exists idx_stores_api_key_hash on public.stores(api_key_hash) where is_active = true;

-- 3. Organization Members (links Supabase Auth users to organizations & optional branch scope)
create table if not exists public.org_members (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    org_id uuid not null references public.organizations(id) on delete cascade,
    role text not null default 'manager' check (role in ('owner', 'area_manager', 'accountant', 'manager')),
    allowed_store_ids uuid[] null,
    created_at timestamptz not null default now(),
    unique (user_id, org_id)
);

create index if not exists idx_org_members_user_id on public.org_members(user_id);
create index if not exists idx_org_members_org_id on public.org_members(org_id);

-- 4. Daily Summaries (fast KPIs per store per business_date)
create table if not exists public.daily_summaries (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references public.organizations(id) on delete cascade,
    store_id uuid not null references public.stores(id) on delete cascade,
    business_date date not null,
    store_name text not null default '',
    gross_sales numeric(14,2) not null default 0,
    net_sales numeric(14,2) not null default 0,
    vat_amount numeric(14,2) not null default 0,
    discount_amount numeric(14,2) not null default 0,
    settled_orders integer not null default 0,
    pending_orders integer not null default 0,
    pending_amount numeric(14,2) not null default 0,
    void_count integer not null default 0,
    void_amount numeric(14,2) not null default 0,
    payment_breakdown jsonb not null default '{}'::jsonb,
    order_types jsonb not null default '{}'::jsonb,
    top_items jsonb not null default '[]'::jsonb,
    crew_performance jsonb not null default '[]'::jsonb,
    latest_z_counter integer null,
    latest_ngrt numeric(14,2) null,
    latest_z_timestamp text null,
    synced_at timestamptz not null default now(),
    unique (store_id, business_date)
);

create index if not exists idx_daily_summaries_org_date on public.daily_summaries(org_id, business_date desc);
create index if not exists idx_daily_summaries_store_date on public.daily_summaries(store_id, business_date desc);

-- 5. Store Heartbeats (online/offline status & app version)
create table if not exists public.store_heartbeats (
    store_id uuid primary key references public.stores(id) on delete cascade,
    org_id uuid not null references public.organizations(id) on delete cascade,
    last_seen_at timestamptz not null default now(),
    app_version text not null default '',
    pending_sync_count integer not null default 0,
    last_error text null
);

create index if not exists idx_store_heartbeats_org on public.store_heartbeats(org_id);

-- 6. Synced Orders (receipt-level drill-down)
create table if not exists public.synced_orders (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references public.organizations(id) on delete cascade,
    store_id uuid not null references public.stores(id) on delete cascade,
    local_order_id integer not null,
    order_no text not null,
    invoice_no text not null default '',
    business_date date not null,
    order_type text not null default 'dine_in',
    status text not null default 'pending',
    gross_total numeric(14,2) not null default 0,
    net_total numeric(14,2) not null default 0,
    vat_amount numeric(14,2) not null default 0,
    discount_amount numeric(14,2) not null default 0,
    discount_type text null,
    payment_method text not null default '',
    cashier_name text not null default '',
    items jsonb not null default '[]'::jsonb,
    ordered_at timestamptz not null,
    synced_at timestamptz not null default now(),
    unique (store_id, order_no)
);

create index if not exists idx_synced_orders_org_date on public.synced_orders(org_id, business_date desc);
create index if not exists idx_synced_orders_store_date on public.synced_orders(store_id, business_date desc);

-- 7. Synced Audit Logs (voids, refunds, manual/senior/PWD discounts)
create table if not exists public.synced_audit_logs (
    id uuid primary key default gen_random_uuid(),
    org_id uuid not null references public.organizations(id) on delete cascade,
    store_id uuid not null references public.stores(id) on delete cascade,
    local_log_id integer not null,
    event_type text not null,
    order_no text not null default '',
    amount numeric(14,2) not null default 0,
    actor_name text not null default '',
    reason text not null default '',
    metadata jsonb not null default '{}'::jsonb,
    occurred_at timestamptz not null,
    synced_at timestamptz not null default now(),
    unique (store_id, local_log_id)
);

create index if not exists idx_synced_audit_logs_org_time on public.synced_audit_logs(org_id, occurred_at desc);
create index if not exists idx_synced_audit_logs_store_time on public.synced_audit_logs(store_id, occurred_at desc);

-- ============================================================================
-- Row-Level Security (RLS)
-- ============================================================================
-- Note: The Cloud Ingestion API uses the Supabase service_role key (server-side only),
-- which bypasses RLS for writes. Web portal users use Supabase Auth (authenticated role)
-- and are strictly limited to SELECT on their own organization/stores.

create or replace function public.user_can_access_org(p_org_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.org_members m
        where m.user_id = auth.uid()
          and m.org_id = p_org_id
    );
$$;

create or replace function public.user_can_access_store(p_org_id uuid, p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
    select exists (
        select 1
        from public.org_members m
        where m.user_id = auth.uid()
          and m.org_id = p_org_id
          and (m.allowed_store_ids is null or p_store_id = any(m.allowed_store_ids))
    );
$$;

alter table public.organizations enable row level security;
alter table public.stores enable row level security;
alter table public.org_members enable row level security;
alter table public.daily_summaries enable row level security;
alter table public.store_heartbeats enable row level security;
alter table public.synced_orders enable row level security;
alter table public.synced_audit_logs enable row level security;

-- organizations
drop policy if exists "org_members_read_organizations" on public.organizations;
create policy "org_members_read_organizations"
    on public.organizations for select
    to authenticated
    using (public.user_can_access_org(id));

-- org_members
drop policy if exists "users_read_own_membership" on public.org_members;
create policy "users_read_own_membership"
    on public.org_members for select
    to authenticated
    using (user_id = auth.uid());

-- stores
drop policy if exists "org_members_read_stores" on public.stores;
create policy "org_members_read_stores"
    on public.stores for select
    to authenticated
    using (public.user_can_access_store(org_id, id));

-- daily_summaries
drop policy if exists "org_members_read_daily_summaries" on public.daily_summaries;
create policy "org_members_read_daily_summaries"
    on public.daily_summaries for select
    to authenticated
    using (public.user_can_access_store(org_id, store_id));

-- store_heartbeats
drop policy if exists "org_members_read_store_heartbeats" on public.store_heartbeats;
create policy "org_members_read_store_heartbeats"
    on public.store_heartbeats for select
    to authenticated
    using (public.user_can_access_store(org_id, store_id));

-- synced_orders
drop policy if exists "org_members_read_synced_orders" on public.synced_orders;
create policy "org_members_read_synced_orders"
    on public.synced_orders for select
    to authenticated
    using (public.user_can_access_store(org_id, store_id));

-- synced_audit_logs
drop policy if exists "org_members_read_synced_audit_logs" on public.synced_audit_logs;
create policy "org_members_read_synced_audit_logs"
    on public.synced_audit_logs for select
    to authenticated
    using (public.user_can_access_store(org_id, store_id));
