import {
  authenticateStore,
  corsHeaders,
  getAdminClient,
  jsonResponse,
} from "../_shared/auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  try {
    const supabase = getAdminClient();
    const { store, error } = await authenticateStore(req, supabase);
    if (error || !store) return error!;

    const body = await req.json().catch(() => ({}));
    const nowIso = new Date().toISOString();

    const { error: hbErr } = await supabase.from("store_heartbeats").upsert(
      {
        store_id: store.storeId,
        org_id: store.orgId,
        last_seen_at: nowIso,
        app_version: String(body?.app_version || ""),
        pending_sync_count: Math.trunc(Number(body?.pending_sync_count ?? 0)),
        last_error: body?.last_error ? String(body.last_error) : null,
      },
      { onConflict: "store_id" }
    );

    if (hbErr) {
      return jsonResponse({ ok: false, error: hbErr.message }, 500);
    }

    return jsonResponse({
      ok: true,
      store_id: store.storeId,
      last_seen_at: nowIso,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: message }, 500);
  }
});
