// Applies new Supabase migrations (supabase/migrations) during a Vercel production build, before `next build`.
// Preview and development builds never touch the database: they share it with production.
//
// Needs a direct or session-pooler connection string in one of:
//   SUPABASE_DB_URL            (set it yourself), or
//   POSTGRES_URL_NON_POOLING   (added by the Vercel ↔ Supabase integration)
import { spawnSync } from "node:child_process";

const env = process.env.VERCEL_ENV;
if (env !== "production" && process.env.FORCE_DB_MIGRATE !== "1") {
  console.log(`[migrate] Skipped: VERCEL_ENV is "${env ?? "unset"}". Migrations only run on production deployments.`);
  process.exit(0);
}

const raw = process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL_NON_POOLING;
if (!raw) {
  console.error(
    "[migrate] No database URL. Set SUPABASE_DB_URL (Supabase → Connect → Session pooler) in Vercel's Production environment, " +
      "or connect the Supabase integration, which adds POSTGRES_URL_NON_POOLING.",
  );
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  console.error("[migrate] The database URL isn't a valid postgres:// URL.");
  process.exit(1);
}
// Keep only sslmode: the integration adds extra query parameters the CLI would send to Postgres as settings.
const sslmode = url.searchParams.get("sslmode") ?? "require";
url.search = "";
url.searchParams.set("sslmode", sslmode);

// Don't migrate some other project by mistake.
const ref = process.env.NEXT_PUBLIC_SUPABASE_PROJECT_ID;
const isLocal = /^(127\.0\.0\.1|localhost)$/.test(url.hostname);
if (ref && !isLocal && !`${decodeURIComponent(url.username)}@${url.hostname}`.includes(ref)) {
  console.error(`[migrate] The database URL doesn't belong to project ${ref} (NEXT_PUBLIC_SUPABASE_PROJECT_ID). Nothing was changed.`);
  process.exit(1);
}

console.log(`[migrate] Applying new migrations to ${isLocal ? "the local database" : `project ${ref ?? url.hostname}`}…`);
const r = spawnSync("npx", ["supabase", "db", "push", `--remote=${url.toString()}`, "--yes", "--skip-vault"], { stdio: "inherit" });
if (r.status !== 0) {
  console.error("[migrate] Migration failed, so the deployment stops here: the live site keeps running the previous version.");
  process.exit(r.status ?? 1);
}
console.log("[migrate] Database is up to date.");
