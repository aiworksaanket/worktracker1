/**
 * Centralized, validated access to the Supabase environment variables.
 *
 * Why this exists: if `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`
 * are missing or still set to the `.env.example` placeholders, the Supabase
 * client is created against a non-existent host. The failure then surfaces in
 * the browser as a cryptic `TypeError: Load failed` (a network-level fetch
 * failure) instead of a clear configuration error. Validating here fails fast
 * with an actionable message.
 *
 * NEXT_PUBLIC_ vars are inlined at build time, so after editing `.env.local`
 * you must restart the dev server for changes to take effect.
 */

/** Placeholder values shipped in `.env.example` — never valid at runtime. */
const PLACEHOLDERS = new Set([
  "https://your-project-ref.supabase.co",
  "your-anon-public-key",
]);

function requireEnv(name: string, value: string | undefined): string {
  if (!value || PLACEHOLDERS.has(value)) {
    throw new Error(
      `[supabase] Missing or placeholder environment variable: ${name}. ` +
        `Set real values in .env.local from Supabase Dashboard -> Project ` +
        `Settings -> API, then restart the dev server.`,
    );
  }
  return value;
}

export function getSupabaseEnv() {
  return {
    url: requireEnv(
      "NEXT_PUBLIC_SUPABASE_URL",
      process.env.NEXT_PUBLIC_SUPABASE_URL,
    ),
    anonKey: requireEnv(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY",
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    ),
  };
}
