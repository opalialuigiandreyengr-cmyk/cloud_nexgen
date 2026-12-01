import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-store-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

export function getAdminClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface AuthenticatedStore {
  storeId: string;
  orgId: string;
  storeCode: string;
  storeName: string;
}

export async function authenticateStore(
  req: Request,
  supabase: SupabaseClient
): Promise<{ store?: AuthenticatedStore; error?: Response }> {
  const rawKey = (req.headers.get("x-store-key") || "").trim();
  if (!rawKey) {
    return { error: jsonResponse({ ok: false, error: "Missing X-Store-Key header" }, 401) };
  }

  const keyHash = await sha256Hex(rawKey);
  const { data: storeRow, error } = await supabase
    .from("stores")
    .select("id, org_id, store_code, name, is_active, organizations!inner(status)")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  if (error) {
    return { error: jsonResponse({ ok: false, error: "Store lookup failed" }, 500) };
  }
  if (!storeRow || !storeRow.is_active) {
    return { error: jsonResponse({ ok: false, error: "Invalid or inactive store key" }, 401) };
  }

  const orgStatus = (storeRow.organizations as { status?: string } | null)?.status;
  if (orgStatus === "suspended") {
    return { error: jsonResponse({ ok: false, error: "Organization is suspended" }, 403) };
  }

  return {
    store: {
      storeId: storeRow.id,
      orgId: storeRow.org_id,
      storeCode: storeRow.store_code,
      storeName: storeRow.name,
    },
  };
}
