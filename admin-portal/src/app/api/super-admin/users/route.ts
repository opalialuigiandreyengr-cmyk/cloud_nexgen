import { NextResponse } from "next/server";
import { requireSuperAdmin } from "@/lib/supabase/admin";

export async function POST(req: Request) {
  try {
    const auth = await requireSuperAdmin();
    if ("errorResponse" in auth) return auth.errorResponse;

    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    const password = String(body?.password || "");
    const orgId = String(body?.org_id || "").trim();
    const role = String(body?.role || "owner").trim();

    if (!email || !password || !orgId) {
      return NextResponse.json(
        { error: "email, password, and org_id are required" },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    // Create user in Supabase Auth (auto-confirmed so they can sign in immediately)
    const { data: created, error: createErr } = await auth.admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    let userId = created?.user?.id;

    if (createErr) {
      // If user already exists, look them up and link them to the org
      const { data: listData, error: listErr } = await auth.admin.auth.admin.listUsers({
        page: 1,
        perPage: 200,
      });
      if (listErr) {
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }
      const existing = listData.users.find(
        (u) => (u.email || "").toLowerCase() === email
      );
      if (!existing) {
        return NextResponse.json({ error: createErr.message }, { status: 400 });
      }
      userId = existing.id;
    }

    if (!userId) {
      return NextResponse.json({ error: "Could not resolve user ID" }, { status: 500 });
    }

    const { data: member, error: memberErr } = await auth.admin
      .from("org_members")
      .upsert(
        {
          user_id: userId,
          org_id: orgId,
          role,
        },
        { onConflict: "user_id,org_id" }
      )
      .select("*")
      .single();

    if (memberErr) {
      return NextResponse.json({ error: memberErr.message }, { status: 400 });
    }

    return NextResponse.json(
      {
        user_id: userId,
        email,
        member,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create user" },
      { status: 500 }
    );
  }
}
