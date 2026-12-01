import Link from "next/link";
import { redirect } from "next/navigation";
import SuperAdminConsole from "@/components/SuperAdminConsole";
import { getServiceAdminClient, isSuperAdminEmail } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Organization, StoreHeartbeat } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SuperAdminPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  if (!isSuperAdminEmail(user.email)) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background p-4">
        <div className="max-w-md w-full bg-white border border-border rounded-xl p-6 text-center space-y-3">
          <h1 className="text-lg font-bold text-foreground">Super-Admin Access Required</h1>
          <p className="text-xs text-muted-foreground">
            Your account (<span className="font-mono">{user.email}</span>) is not listed in{" "}
            <code className="font-mono">SUPER_ADMIN_EMAILS</code>.
          </p>
          <Link
            href="/"
            className="inline-block rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Return to Owner Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const admin = getServiceAdminClient();
  const [orgsRes, storesRes, hbRes] = await Promise.all([
    admin.from("organizations").select("*").order("created_at", { ascending: false }),
    admin
      .from("stores")
      .select("id, org_id, store_code, name, timezone, api_key_prefix, is_active, created_at")
      .order("created_at", { ascending: false }),
    admin.from("store_heartbeats").select("*"),
  ]);

  return (
    <SuperAdminConsole
      adminEmail={user.email || ""}
      initialOrgs={(orgsRes.data || []) as Organization[]}
      initialStores={storesRes.data || []}
      initialHeartbeats={(hbRes.data || []) as StoreHeartbeat[]}
    />
  );
}
