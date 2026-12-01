# Deploying the Cloud Control Plane to Supabase

## 1. Run the Phase 1 Database Migration
1. Open your Supabase project → **SQL Editor** → **New query**.
2. Paste `cloud/supabase/migrations/001_cloud_control_plane.sql` and click **Run**.
3. Run `cloud/supabase/seed_example.sql` (after editing your store name & key) to create your first test store.

## 2. Deploy the Phase 2 Edge Functions
From `cloud/` (using the Supabase CLI):

```bash
npx supabase login
npx supabase link --project-ref <YOUR_PROJECT_REF>

npx supabase functions deploy sync-summary --no-verify-jwt
npx supabase functions deploy sync-batch --no-verify-jwt
npx supabase functions deploy sync-heartbeat --no-verify-jwt
```

> **Why `--no-verify-jwt`?**  
> Store POS terminals authenticate with their own `X-Store-Key` header (validated against `stores.api_key_hash`), not a Supabase Auth user JWT.

## 3. Test with `curl`
```bash
curl -X POST "https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/sync-heartbeat" ^
  -H "Content-Type: application/json" ^
  -H "X-Store-Key: nxp_live_savore_main_001_change_me" ^
  -d "{\"app_version\":\"1.0.0\",\"pending_sync_count\":0}"
```
