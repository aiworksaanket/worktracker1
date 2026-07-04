import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseEnv } from "@/lib/supabase/env";
import {
  SESSION_ONLY_COOKIE,
  asSessionCookieOptions,
} from "@/lib/auth/remember-me";
import type { Database } from "@/types/database";

/**
 * Session refresh + route protection for the Next.js 16 Proxy layer
 * (formerly Middleware). Runs on every matched request in the nodejs runtime.
 *
 * Responsibilities:
 * 1. Refresh the Supabase auth cookie so server requests stay authenticated.
 * 2. Redirect unauthenticated users to `/login` for any non-public route.
 *
 * Keep this focused on auth/session only — tracker logic lives elsewhere.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        const sessionOnly =
          request.cookies.get(SESSION_ONLY_COOKIE)?.value === "1";

        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          const cookieOptions =
            sessionOnly && value
              ? asSessionCookieOptions(options)
              : options;
          supabaseResponse.cookies.set(name, value, cookieOptions);
        });
      },
    },
  });

  // IMPORTANT: do not run code between createServerClient and getUser().
  // getUser() revalidates the token and refreshes the cookie if needed.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublicRoute =
    pathname.startsWith("/login") || pathname.startsWith("/auth");

  if (!user && !isPublicRoute) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  // IMPORTANT: return the supabaseResponse object as-is so refreshed cookies
  // are passed back to the browser.
  return supabaseResponse;
}
