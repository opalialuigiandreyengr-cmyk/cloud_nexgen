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
      <main className="access-page">
        <div className="panel access-panel">
          <h1>Admin access required</h1>
          <p>{user.email} doesn’t have access to the admin console.</p>
          <Link href="/" className="button primary">
            Return to owner dashboard
          </Link>
        </div>
      </main>
    );
  }

  const admin = getServiceAdminClient();
  const [orgsRes, storesRes, hbRes] = await Promise.all([
    admin
      .from("organizations")
      .select("*")
      .order("created_at", { ascending: false }),
    admin
      .from("stores")
      .select(
        "id, org_id, store_code, name, timezone, api_key_prefix, is_active, created_at",
      )
      .order("created_at", { ascending: false }),
    admin.from("store_heartbeats").select("*"),
  ]);

  return (
    <SuperAdminConsole
      adminEmail={user.email || ""}
      snapshotAt={Date.now()}
      initialOrgs={(orgsRes.data || []) as Organization[]}
      initialStores={storesRes.data || []}
      initialHeartbeats={(hbRes.data || []) as StoreHeartbeat[]}
      initialLoadError={
        orgsRes.error || storesRes.error || hbRes.error
          ? "Some admin data could not be loaded."
          : undefined
      }
    />
  );
}
