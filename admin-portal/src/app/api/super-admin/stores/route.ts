import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/supabase/admin";

function generateStoreKey() {
  const raw = `nxp_live_${crypto.randomBytes(18).toString("hex")}`;
  const hash = crypto.createHash("sha256").update(raw).digest("hex");
  const prefix = raw.slice(0, 14);
  return { raw, hash, prefix };
}

export async function POST(req: Request) {
  try {
    const auth = await requireSuperAdmin();
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await req.json();
    const orgId = String(body?.org_id || "").trim();
    const name = String(body?.name || "").trim();
    const storeCode = String(body?.store_code || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-");
    const timezone = String(body?.timezone || "Asia/Manila").trim();

    if (!orgId || !name || !storeCode) {
      return NextResponse.json(
        { error: "org_id, name, and store_code are required" },
        { status: 400 }
      );
    }

    const key = generateStoreKey();

    const { data, error } = await auth.admin
      .from("stores")
      .insert({
        org_id: orgId,
        store_code: storeCode,
        name,
        timezone,
        api_key_hash: key.hash,
        api_key_prefix: key.prefix,
        is_active: true,
      })
      .select("id, org_id, store_code, name, timezone, api_key_prefix, is_active, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json(
      {
        store: data,
        raw_api_key: key.raw,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create store" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  try {
    const auth = await requireSuperAdmin();
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await req.json();
    const storeId = String(body?.store_id || "").trim();
    if (!storeId) {
      return NextResponse.json({ error: "store_id is required" }, { status: 400 });
    }

    const updates: Record<string, unknown> = {};
    let rawKey: string | null = null;

    if (typeof body?.is_active === "boolean") {
      updates.is_active = body.is_active;
    }
    if (body?.rotate_key === true) {
      const key = generateStoreKey();
      updates.api_key_hash = key.hash;
      updates.api_key_prefix = key.prefix;
      rawKey = key.raw;
    }

    const { data, error } = await auth.admin
      .from("stores")
      .update(updates)
      .eq("id", storeId)
      .select("id, org_id, store_code, name, timezone, api_key_prefix, is_active, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ store: data, raw_api_key: rawKey });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update store" },
      { status: 500 }
    );
  }
}
