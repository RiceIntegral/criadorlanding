import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

// Service-role client — bypasses RLS. ONLY use in:
//   - webhook handlers (Stripe, etc.)
//   - admin endpoints (gated by admin role check first)
//   - usage_events inserts and quota RPCs called from trusted server code
// NEVER import from a route that returns data to end users without an
// explicit ownership/role check upstream.
export function createAdminClient() {
  return createSupabaseClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
