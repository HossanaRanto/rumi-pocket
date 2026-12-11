/**
 * Public Supabase settings, safe for the browser.
 *
 * Supabase now issues a publishable key (sb_publishable_…) and a secret key (sb_secret_…)
 * in Project Settings → API Keys. The publishable key replaces the legacy "anon" JWT;
 * NEXT_PUBLIC_SUPABASE_ANON_KEY is still read as a fallback so older setups keep working.
 *
 * NEXT_PUBLIC_* values are inlined at build time, so they must be read with literal names.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase settings: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
  );
}

// A secret key in a NEXT_PUBLIC_ variable would ship to every browser.
if (SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")) {
  throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key there and put the secret key in SUPABASE_SECRET_KEY.");
}
