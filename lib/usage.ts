import { createAdminClient } from "@/lib/supabase/admin";

// US$ per million tokens. Update when Anthropic pricing changes.
const PRICING: Record<string, { input: number; output: number; cacheRead: number; cacheCreate: number }> = {
  "claude-sonnet-4-6": { input: 3, output: 15, cacheRead: 0.3, cacheCreate: 3.75 },
  "claude-opus-4-7":   { input: 15, output: 75, cacheRead: 1.5, cacheCreate: 18.75 },
  "claude-haiku-4-5":  { input: 0.8, output: 4, cacheRead: 0.08, cacheCreate: 1 },
};

export interface UsageInput {
  userId: string;
  siteId?: string | null;
  kind: "generate" | "chat_edit" | "export" | "asset_upload";
  model?: string;
  tokensInput?: number;
  tokensOutput?: number;
  tokensCacheRead?: number;
  tokensCacheCreate?: number;
}

function costCents(input: UsageInput): number {
  if (!input.model) return 0;
  const p = PRICING[input.model];
  if (!p) return 0;
  const dollars =
    ((input.tokensInput ?? 0) * p.input +
      (input.tokensOutput ?? 0) * p.output +
      (input.tokensCacheRead ?? 0) * p.cacheRead +
      (input.tokensCacheCreate ?? 0) * p.cacheCreate) /
    1_000_000;
  return Math.round(dollars * 100);
}

// Records a single Claude API call (or other billable action) for telemetry.
// Aggregations (per-user spend, daily totals) are computed on demand from
// this table — single source of truth, no read-modify-write races.
export async function logUsage(input: UsageInput): Promise<void> {
  const supabase = createAdminClient();
  await supabase.from("usage_events").insert({
    user_id: input.userId,
    site_id: input.siteId ?? null,
    kind: input.kind,
    tokens_input: input.tokensInput ?? 0,
    tokens_output: input.tokensOutput ?? 0,
    tokens_cache_read: input.tokensCacheRead ?? 0,
    tokens_cache_create: input.tokensCacheCreate ?? 0,
    cost_cents: costCents(input),
    model: input.model ?? null,
  });
}
