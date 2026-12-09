import { redirect } from "next/navigation";
import type { Metadata } from "next";
import DashboardShell from "@/components/DashboardShell";
import { getManilaDateString } from "@/lib/format";
import { isSuperAdminEmail } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  DailySummary,
  Organization,
  Store,
  StoreHeartbeat,
  SyncedActivityLog,
  SyncedAuditLog,
  SyncedOrder,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { other: { "text-scale": "scale" } };

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const params = await searchParams;
  const superAdmin = isSuperAdminEmail(user.email);
  if (superAdmin && params?.view !== "owner") {
    redirect("/super-admin");
  }

  const today = getManilaDateString(0);
  const ytdStart = `${today.slice(0, 4)}-01-01`;
  const historyStart = [ytdStart, getManilaDateString(-59)].sort()[0];

  const [orgRes, storesRes, hbRes, sumRes, auditRes, ordersRes, activityRes] = await Promise.all([
    supabase.from("organizations").select("id, name, slug, status").limit(1),
    supabase
      .from("stores")
      .select("id, org_id, store_code, name, timezone, is_active")
      .order("name", { ascending: true }),
    supabase.from("store_heartbeats").select("*"),
    supabase
      .from("daily_summaries")
      .select("*")
      .gte("business_date", historyStart)
      .lte("business_date", today)
      .order("business_date", { ascending: false }),
    supabase
      .from("synced_audit_logs")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(500),
    supabase
      .from("synced_orders")
      .select("*")
      .gte("business_date", historyStart)
      .lte("business_date", today)
      .order("ordered_at", { ascending: false })
      .limit(2000),
    supabase
      .from("synced_activity_logs")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(500),
  ]);

  const organization =
    ((orgRes.data || [])[0] as Organization | undefined) || null;
  const stores = (storesRes.data || []) as Store[];
  const heartbeats = (hbRes.data || []) as StoreHeartbeat[];
  const summaries = (sumRes.data || []) as DailySummary[];
  const audits = (auditRes.data || []) as SyncedAuditLog[];
  const orders = (ordersRes.data || []) as SyncedOrder[];
  const activityLogs = (activityRes.data || []) as SyncedActivityLog[];

  return (
    <DashboardShell
      userEmail={user.email || ""}
      snapshotAt={Date.now()}
      isSuperAdmin={superAdmin}
      organization={organization}
      stores={stores}
      heartbeats={heartbeats}
      initialSummaries={summaries}
      initialAudits={audits}
      initialOrders={orders}
      initialActivityLogs={activityLogs}
      initialFrom={getManilaDateString(-29)}
      initialTo={today}
      initialHistoryStart={historyStart}
      initialLoadError={
        orgRes.error ||
        storesRes.error ||
        hbRes.error ||
        sumRes.error ||
        auditRes.error
          ? "Some dashboard data could not be loaded."
          : undefined
      }
    />
  );
}
