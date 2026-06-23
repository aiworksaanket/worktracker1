import { createBrowserClient } from "@supabase/ssr";

import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Browser-side Supabase client.
 *
 * Use this in Client Components (e.g. the login form) where auth actions are
 * triggered by user interaction. It reads/writes the session cookie in the
 * browser so that subsequent server requests stay authenticated.
 *
 * Future phases: use this for client-side tracker reads/mutations that need
 * realtime or optimistic updates. Keep auth concerns out of Zustand.
 */
export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, anonKey);
}
