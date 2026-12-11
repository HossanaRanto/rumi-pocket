/**
 * Public Supabase settings, safe for the browser.
 *
 * Where Supabase is:
 * - Hosted: NEXT_PUBLIC_SUPABASE_PROJECT_ID (the project ref, e.g. "abcdefghijklmnopqrst").
 *   The URL becomes https://<project id>.supabase.co.
 * - Local or custom domain: NEXT_PUBLIC_SUPABASE_URL (e.g. http://127.0.0.1:54321). When set, it wins.
 *
 * Keys come from Project Settings → API Keys: the publishable key (sb_publishable_…) here,
 * the secret key (sb_secret_…) only on the server, in SUPABASE_SECRET_KEY (see admin.ts).
 * NEXT_PUBLIC_SUPABASE_ANON_KEY (legacy JWT) is still read as a fallback for the publishable key.
 *
 * NEXT_PUBLIC_* values are inlined at build time, so they must be read with literal names.
 */

const PROJECT_ID_PATTERN = /^[a-z0-9]{20}$/;

export function resolveSupabaseUrl(url: string | undefined, projectId: string | undefined): string {
  const id = projectId?.trim();
  if (id && !PROJECT_ID_PATTERN.test(id)) {
    throw new Error(
      `NEXT_PUBLIC_SUPABASE_PROJECT_ID "${id}" doesn't look like a project ID: it should be 20 lowercase letters and digits (Project Settings → General → Project ID).`,
    );
  }

  const explicit = url?.trim().replace(/\/+$/, "");
  if (explicit) {
    // Both set: catch an URL that points at a different hosted project than the ID.
    const ref = explicit.match(/^https:\/\/([a-z0-9]+)\.supabase\.co$/)?.[1];
    if (id && ref && ref !== id) {
      throw new Error(
        `NEXT_PUBLIC_SUPABASE_URL points to project "${ref}" but NEXT_PUBLIC_SUPABASE_PROJECT_ID is "${id}". Keep only one of them, or make them match.`,
      );
    }
    return explicit;
  }
  return id ? `https://${id}.supabase.co` : "";
}

export const SUPABASE_URL = resolveSupabaseUrl(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PROJECT_ID,
);
export const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
  throw new Error(
    "Missing Supabase settings: set NEXT_PUBLIC_SUPABASE_PROJECT_ID (or NEXT_PUBLIC_SUPABASE_URL for local) and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see .env.example).",
  );
}

// A secret key in a NEXT_PUBLIC_ variable would ship to every browser.
if (SUPABASE_PUBLISHABLE_KEY.startsWith("sb_secret_")) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY holds a secret key. Use the publishable key there and put the secret key in SUPABASE_SECRET_KEY.",
  );
}
