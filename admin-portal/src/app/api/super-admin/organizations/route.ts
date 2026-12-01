import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/supabase/admin";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `org-${Date.now()}`;
}

export async function GET() {
  try {
    const auth = await requireSuperAdmin();
    if ("errorResponse" in auth) return auth.errorResponse;

    const [orgsRes, storesRes, hbRes, membersRes] = await Promise.all([
      auth.admin.from("organizations").select("*").order("created_at", { ascending: false }),
      auth.admin
        .from("stores")
        .select("id, org_id, store_code, name, timezone, api_key_prefix, is_active, created_at")
        .order("created_at", { ascending: false }),
      auth.admin.from("store_heartbeats").select("*"),
      auth.admin.from("org_members").select("id, user_id, org_id, role"),
    ]);

    if (orgsRes.error) {
      return NextResponse.json({ error: orgsRes.error.message }, { status: 500 });
    }

    return NextResponse.json({
      organizations: orgsRes.data || [],
      stores: storesRes.data || [],
      heartbeats: hbRes.data || [],
      members: membersRes.data || [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load organizations" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const auth = await requireSuperAdmin();
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await req.json();
    const name = String(body?.name || "").trim();
    const status = String(body?.status || "active").trim();

    if (!name) {
      return NextResponse.json({ error: "Organization name is required" }, { status: 400 });
    }

    const baseSlug = slugify(String(body?.slug || name));
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;

    const { data, error } = await auth.admin
      .from("organizations")
      .insert({ name, slug, status })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ organization: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create organization" },
      { status: 500 }
    );
  }
}
