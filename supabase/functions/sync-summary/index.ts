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

    const body = await req.json();
    const businessDate = String(body?.business_date || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDate)) {
      return jsonResponse({ ok: false, error: "Invalid or missing business_date (YYYY-MM-DD)" }, 400);
    }

    const kpis = body?.kpis || {};
    const latestZ = body?.latest_z_reading || null;
    const nowIso = new Date().toISOString();

    const summaryRow = {
      org_id: store.orgId,
      store_id: store.storeId,
      business_date: businessDate,
      store_name: String(body?.store_name || store.storeName || ""),
      gross_sales: Number(kpis.gross_sales ?? 0),
      net_sales: Number(kpis.net_sales ?? 0),
      vat_amount: Number(kpis.vat_amount ?? 0),
      discount_amount: Number(kpis.discount_amount ?? 0),
      settled_orders: Math.trunc(Number(kpis.settled_orders ?? 0)),
      pending_orders: Math.trunc(Number(kpis.pending_orders ?? 0)),
      pending_amount: Number(kpis.pending_amount ?? 0),
      void_count: Math.trunc(Number(kpis.void_refund_count ?? 0)),
      void_amount: Number(kpis.void_refund_amount ?? 0),
      payment_breakdown: body?.payment_breakdown || {},
      order_types: body?.order_types || {},
      top_items: Array.isArray(body?.top_items) ? body.top_items : [],
      product_mix: Array.isArray(body?.product_mix) ? body.product_mix : [],
      category_mix: Array.isArray(body?.category_mix) ? body.category_mix : [],
      crew_performance: Array.isArray(body?.crew_performance) ? body.crew_performance : [],
      latest_z_counter: latestZ?.z_counter != null ? Math.trunc(Number(latestZ.z_counter)) : null,
      latest_ngrt: latestZ?.current_ngrt != null ? Number(latestZ.current_ngrt) : null,
      latest_z_timestamp: latestZ?.timestamp ? String(latestZ.timestamp) : null,
      latest_z_text: latestZ?.text ? String(latestZ.text) : null,
      synced_at: nowIso,
    };

    const { error: upsertErr } = await supabase
      .from("daily_summaries")
      .upsert(summaryRow, { onConflict: "store_id,business_date" });

    if (upsertErr) {
      return jsonResponse({ ok: false, error: upsertErr.message }, 500);
    }

    await supabase.from("store_heartbeats").upsert(
      {
        store_id: store.storeId,
        org_id: store.orgId,
        last_seen_at: nowIso,
        app_version: String(body?.app_version || ""),
        pending_sync_count: Math.trunc(Number(body?.pending_sync_count ?? 0)),
        last_error: null,
      },
      { onConflict: "store_id" }
    );

    return jsonResponse({
      ok: true,
      store_id: store.storeId,
      business_date: businessDate,
      synced_at: nowIso,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: message }, 500);
  }
});
