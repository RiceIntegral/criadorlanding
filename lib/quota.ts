import { createAdminClient } from "@/lib/supabase/admin";

export type QuotaResult =
  | { ok: true }
  | { ok: false; reason: "blocked" | "quota_exhausted" | "user_not_found" };

// Atomically checks and increments the user's daily Claude message quota.
// Backed by the SQL RPC `check_and_increment_quota` which also auto-resets
// the counter when the rolling 24h window expires.
export async function checkAndIncrementQuota(userId: string): Promise<QuotaResult> {
  const supabase = createAdminClient();

  const { data: profile, error: pErr } = await supabase
    .from("profiles")
    .select("is_blocked, messages_used_today, messages_quota_daily")
    .eq("id", userId)
    .maybeSingle();

  if (pErr || !profile) return { ok: false, reason: "user_not_found" };
  if (profile.is_blocked) return { ok: false, reason: "blocked" };

  const { data, error } = await supabase.rpc("check_and_increment_quota", { p_user_id: userId });
  if (error) return { ok: false, reason: "user_not_found" };
  if (data === true) return { ok: true };
  return { ok: false, reason: "quota_exhausted" };
}
