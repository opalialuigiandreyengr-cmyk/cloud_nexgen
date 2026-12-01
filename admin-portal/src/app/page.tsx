import { redirect } from "next/navigation";
import DashboardShell from "@/components/DashboardShell";
import { getManilaDateString } from "@/lib/format";
import { isSuperAdminEmail } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type {
  DailySummary,
  Organization,
  Store,
  StoreHeartbeat,
  SyncedAuditLog,
} from "@/lib/types";

export const dynamic = "force-dynamic";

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

  const [orgRes, storesRes, hbRes, sumRes, auditRes] = await Promise.all([
    supabase.from("organizations").select("id, name, slug, status").limit(1),
    supabase
      .from("stores")
      .select("id, org_id, store_code, name, timezone, is_active")
      .order("name", { ascending: true }),
    supabase.from("store_heartbeats").select("*"),
    supabase
      .from("daily_summaries")
      .select("*")
      .gte("business_date", ytdStart)
      .lte("business_date", today)
      .order("business_date", { ascending: false }),
    supabase
      .from("synced_audit_logs")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(100),
  ]);

  const organization = ((orgRes.data || [])[0] as Organization | undefined) || null;
  const stores = (storesRes.data || []) as Store[];
  const heartbeats = (hbRes.data || []) as StoreHeartbeat[];
  const summaries = (sumRes.data || []) as DailySummary[];
  const audits = (auditRes.data || []) as SyncedAuditLog[];

  return (
    <DashboardShell
      userEmail={user.email || ""}
      isSuperAdmin={superAdmin}
      organization={organization}
      stores={stores}
      heartbeats={heartbeats}
      initialSummaries={summaries}
      initialAudits={audits}
      initialFrom={today}
      initialTo={today}
    />
  );
}
