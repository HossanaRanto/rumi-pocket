import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { SUPABASE_URL } from "./env";

/**
 * Server-only client with the secret key (sb_secret_…). It bypasses row-level security,
 * so use it only for trusted server work (admin tasks, background jobs), never with
 * values a user controls without checking them first. Never expose it to the browser.
 */
export function createAdminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY is not set (Project Settings → API Keys → Secret keys).");
  return createClient<Database>(SUPABASE_URL, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
