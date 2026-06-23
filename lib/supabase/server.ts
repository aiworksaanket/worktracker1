import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

/**
 * Server-side Supabase client (Server Components, Route Handlers, Server
 * Actions).
 *
 * Next.js 16 note: `cookies()` is an async Request API, so this factory is
 * async and must be awaited. We bridge Supabase's cookie interface to the
 * Next.js cookie store via `getAll` / `setAll`.
 *
 * This is the source of truth for auth on the server. The protected layout
 * uses it to read the session and fetch the user's profile server-side.
 */
export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        // `setAll` is a no-op when called during the render of a Server
        // Component (cookies are read-only there). The proxy refreshes the
        // session cookie, so this try/catch can be safely ignored.
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component — ignore.
        }
      },
    },
  });
}
