-- Example: Provision your first Organization & Store in Supabase SQL Editor.
-- Replace values before running.

-- 1. Create an organization
insert into public.organizations (name, slug, status)
values ('Savore Demo', 'savore-demo', 'active')
on conflict (slug) do nothing;

-- 2. Generate a store API key (example: 'nxp_live_savore_main_001_change_me')
--    Store ONLY the SHA-256 hash in `stores.api_key_hash`.
--    Put the raw key in your store's `.env` / POS Settings as `STORE_API_KEY`.
insert into public.stores (org_id, store_code, name, api_key_hash, api_key_prefix)
select
    o.id,
    'savore-main',
    'Savore Main Branch',
    encode(digest('nxp_live_savore_main_001_change_me', 'sha256'), 'hex'),
    'nxp_live'
from public.organizations o
where o.slug = 'savore-demo'
on conflict (org_id, store_code) do nothing;

-- 3. Link a Supabase Auth user (from Authentication -> Users) as the org owner
-- insert into public.org_members (user_id, org_id, role)
-- select '<AUTH_USER_UUID>'::uuid, o.id, 'owner'
-- from public.organizations o
-- where o.slug = 'savore-demo';
