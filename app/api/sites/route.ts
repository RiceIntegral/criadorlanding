import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const createSchema = z.object({
  name: z.string().min(1).max(80),
});

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  const { data, error } = await supabase
    .from("sites")
    .select("id, name, slug, status, updated_at, current_version_id")
    .order("updated_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ sites: data ?? [] });
}

export async function POST(req: NextRequest) {
  const json = await req.json().catch(() => null);
  const parsed = createSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  // Enforce sites_quota for the user's plan.
  const { data: profile } = await supabase
    .from("profiles")
    .select("sites_quota")
    .eq("id", user.id)
    .maybeSingle();

  const { count } = await supabase
    .from("sites")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", user.id);

  if ((profile?.sites_quota ?? 1) <= (count ?? 0)) {
    return NextResponse.json({ error: "sites_quota_exceeded" }, { status: 403 });
  }

  const slug = `${parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30)}-${crypto.randomUUID().slice(0, 6)}`;

  const { data, error } = await supabase
    .from("sites")
    .insert({ owner_id: user.id, name: parsed.data.name, slug })
    .select("id, name, slug")
    .single();

  if (error || !data) return NextResponse.json({ error: error?.message }, { status: 500 });
  return NextResponse.json({ site: data });
}
