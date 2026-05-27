import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateLimiter, ipLimiter, clientIp } from "@/lib/ratelimit";
import { checkAndIncrementQuota } from "@/lib/quota";
import { sanitizeGeneratedHtml } from "@/lib/sanitize";
import { logUsage } from "@/lib/usage";
import { anthropic, MODELS, MAX_OUTPUT_TOKENS, MAX_USER_PROMPT_CHARS } from "@/lib/claude/client";
import { SYSTEM_PROMPT_GENERATE, buildUserMessage } from "@/lib/claude/prompts";
import { parseGeneratedOutput } from "@/lib/claude/parse";

export const runtime = "nodejs";
export const maxDuration = 60;

const bodySchema = z.object({
  siteId: z.string().uuid(),
  prompt: z.string().min(3).max(MAX_USER_PROMPT_CHARS),
  templateSnippet: z.string().max(50_000).optional(),
});

function slugify(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
}

export async function POST(req: NextRequest) {
  // ---- 1. Body size + parse ----
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (contentLength > 200_000) {
    return new NextResponse("Payload too large", { status: 413 });
  }

  const json = await req.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", issues: parsed.error.flatten() }, { status: 400 });
  }

  // ---- 2. Auth ----
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  // ---- 3. Ownership of the site ----
  const { data: site, error: siteErr } = await supabase
    .from("sites")
    .select("id, owner_id, name")
    .eq("id", parsed.data.siteId)
    .maybeSingle();

  if (siteErr || !site) return new NextResponse("Not found", { status: 404 });
  if (site.owner_id !== user.id) return new NextResponse("Forbidden", { status: 403 });

  // ---- 4. IP rate limit (cheap, fail-open on Upstash timeout) ----
  const ip = clientIp(req);
  const ipLim = await ipLimiter.limit(ip);
  if (!ipLim.success) {
    return new NextResponse("Too many requests from this network", {
      status: 429,
      headers: { "Retry-After": String(Math.ceil((ipLim.reset - Date.now()) / 1000)) },
    });
  }

  // ---- 5. Per-user rate limit ----
  const userLim = await generateLimiter.limit(`u:${user.id}`);
  if (!userLim.success) {
    return new NextResponse("Slow down — wait a few seconds and try again", {
      status: 429,
      headers: { "Retry-After": String(Math.ceil((userLim.reset - Date.now()) / 1000)) },
    });
  }

  // ---- 6. Daily quota check (atomic SQL increment) ----
  const quota = await checkAndIncrementQuota(user.id);
  if (!quota.ok) {
    const code = quota.reason === "blocked" ? 403 : 429;
    return NextResponse.json({ error: quota.reason }, { status: code });
  }

  // ---- 7. Call Claude with prompt caching on the system prompt ----
  const startedAt = Date.now();
  let response;
  try {
    response = await anthropic().messages.create({
      model: MODELS.generate,
      max_tokens: MAX_OUTPUT_TOKENS,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT_GENERATE,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [
        {
          role: "user",
          content: buildUserMessage(parsed.data.prompt, parsed.data.templateSnippet),
        },
      ],
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "unknown";
    return NextResponse.json({ error: "claude_failed", detail: msg }, { status: 502 });
  }

  // ---- 8. Parse + sanitize ----
  const rawText = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as { type: "text"; text: string }).text)
    .join("\n");

  let site_out;
  try {
    site_out = parseGeneratedOutput(rawText);
  } catch (e) {
    return NextResponse.json({ error: "parse_failed", detail: (e as Error).message }, { status: 502 });
  }

  const { html: cleanHtml, flagged } = sanitizeGeneratedHtml(site_out.html);

  // ---- 9. Persist the new version ----
  const admin = createAdminClient();

  const { data: version, error: vErr } = await admin
    .from("site_versions")
    .insert({
      site_id: site.id,
      html: cleanHtml,
      css: site_out.css,
      js: site_out.js,
      source: "generate",
      prompt: parsed.data.prompt.slice(0, 2000),
    })
    .select("id")
    .single();

  if (vErr || !version) {
    return NextResponse.json({ error: "persist_failed", detail: vErr?.message }, { status: 500 });
  }

  await admin.from("sites").update({
    current_version_id: version.id,
    updated_at: new Date().toISOString(),
    slug: site.name ? slugify(site.name) + "-" + site.id.slice(0, 6) : site.id.slice(0, 8),
  }).eq("id", site.id);

  // ---- 10. Telemetry: tokens, cache hit, latency, flagged patterns ----
  await logUsage({
    userId: user.id,
    siteId: site.id,
    kind: "generate",
    model: MODELS.generate,
    tokensInput: response.usage.input_tokens,
    tokensOutput: response.usage.output_tokens,
    tokensCacheRead: response.usage.cache_read_input_tokens ?? 0,
    tokensCacheCreate: response.usage.cache_creation_input_tokens ?? 0,
  });

  if (flagged.length > 0) {
    console.warn("[generate] sanitizer flagged patterns:", { userId: user.id, siteId: site.id, flagged });
  }

  return NextResponse.json({
    ok: true,
    versionId: version.id,
    html: cleanHtml,
    css: site_out.css,
    js: site_out.js,
    summary: site_out.summary,
    flagged,
    latencyMs: Date.now() - startedAt,
    usage: {
      input: response.usage.input_tokens,
      output: response.usage.output_tokens,
      cacheRead: response.usage.cache_read_input_tokens ?? 0,
      cacheCreate: response.usage.cache_creation_input_tokens ?? 0,
    },
  });
}
