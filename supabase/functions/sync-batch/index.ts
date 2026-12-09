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
    const ordersInput = Array.isArray(body?.orders) ? body.orders : [];
    const logsInput = Array.isArray(body?.audit_logs) ? body.audit_logs : [];
    const activityInput = Array.isArray(body?.activity_logs) ? body.activity_logs : [];
    const nowIso = new Date().toISOString();

    let ordersSynced = 0;
    if (ordersInput.length > 0) {
      const orderRows = ordersInput.map((o: Record<string, unknown>) => ({
        org_id: store.orgId,
        store_id: store.storeId,
        local_order_id: Math.trunc(Number(o.local_order_id ?? 0)),
        order_no: String(o.order_no || ""),
        invoice_no: String(o.invoice_no || ""),
        business_date: String(o.business_date || nowIso.slice(0, 10)),
        order_type: String(o.order_type || "dine_in"),
        status: String(o.status || "pending"),
        gross_total: Number(o.gross_total ?? 0),
        net_total: Number(o.net_total ?? 0),
        vat_amount: Number(o.vat_amount ?? 0),
        discount_amount: Number(o.discount_amount ?? 0),
        discount_type: o.discount_type ? String(o.discount_type) : null,
        payment_method: String(o.payment_method || ""),
        cashier_name: String(o.cashier_name || ""),
        items: Array.isArray(o.items) ? o.items : [],
        ordered_at: String(o.ordered_at || nowIso),
        synced_at: nowIso,
      })).filter((r: { order_no: string }) => r.order_no.length > 0);

      if (orderRows.length > 0) {
        const { error: orderErr } = await supabase
          .from("synced_orders")
          .upsert(orderRows, { onConflict: "store_id,order_no" });
        if (orderErr) {
          return jsonResponse({ ok: false, error: orderErr.message }, 500);
        }
        ordersSynced = orderRows.length;
      }
    }

    let auditLogsSynced = 0;
    if (logsInput.length > 0) {
      const logRows = logsInput.map((l: Record<string, unknown>) => ({
        org_id: store.orgId,
        store_id: store.storeId,
        local_log_id: Math.trunc(Number(l.local_log_id ?? 0)),
        event_type: String(l.event_type || "unknown"),
        order_no: String(l.order_no || ""),
        amount: Number(l.amount ?? 0),
        actor_name: String(l.actor_name || ""),
        reason: String(l.reason || ""),
        metadata: (l.metadata && typeof l.metadata === "object") ? l.metadata : {},
        occurred_at: String(l.occurred_at || nowIso),
        synced_at: nowIso,
      })).filter((r: { local_log_id: number }) => r.local_log_id > 0);

      if (logRows.length > 0) {
        const { error: logErr } = await supabase
          .from("synced_audit_logs")
          .upsert(logRows, { onConflict: "store_id,local_log_id" });
        if (logErr) {
          return jsonResponse({ ok: false, error: logErr.message }, 500);
        }
        auditLogsSynced = logRows.length;
      }
    }

    let activityLogsSynced = 0;
    if (activityInput.length > 0) {
      const activityRows = activityInput.map((a: Record<string, unknown>) => ({
        org_id: store.orgId,
        store_id: store.storeId,
        local_log_id: Math.trunc(Number(a.local_log_id ?? 0)),
        trxn_no: String(a.trxn_no || ""),
        event_type: String(a.event_type || "ACTIVITY"),
        description: String(a.description || ""),
        actor_name: String(a.actor_name || ""),
        order_no: String(a.order_no || ""),
        reference_no: String(a.reference_no || ""),
        date_range: String(a.date_range || ""),
        details: (a.details && typeof a.details === "object") ? a.details : {},
        occurred_at: String(a.occurred_at || nowIso),
        synced_at: nowIso,
      })).filter((r: { local_log_id: number }) => r.local_log_id > 0);

      if (activityRows.length > 0) {
        const { error: actErr } = await supabase
          .from("synced_activity_logs")
          .upsert(activityRows, { onConflict: "store_id,local_log_id" });
        if (actErr) {
          return jsonResponse({ ok: false, error: actErr.message }, 500);
        }
        activityLogsSynced = activityRows.length;
      }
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
      orders_synced: ordersSynced,
      audit_logs_synced: auditLogsSynced,
      activity_logs_synced: activityLogsSynced,
      synced_at: nowIso,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return jsonResponse({ ok: false, error: message }, 500);
  }
});
