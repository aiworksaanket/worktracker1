import { createBrowserClient } from "@supabase/ssr";

import { asSessionCookieOptions } from "@/lib/auth/remember-me";
import { getSupabaseEnv } from "@/lib/supabase/env";
import type { Database } from "@/types/database";

function readDocumentCookies() {
  if (!document.cookie) return [];
  return document.cookie.split("; ").filter(Boolean).map((part) => {
    const eq = part.indexOf("=");
    const name = decodeURIComponent(part.slice(0, eq));
    const value = decodeURIComponent(part.slice(eq + 1));
    return { name, value };
  });
}

function normalizeSameSite(
  value: boolean | "lax" | "strict" | "none" | undefined
): "lax" | "strict" | "none" | undefined {
  if (value === true) return "lax";
  if (value === false) return undefined;
  return value;
}

function writeDocumentCookie(
  name: string,
  value: string,
  options?: { path?: string; maxAge?: number; sameSite?: "lax" | "strict" | "none" }
) {
  let cookie = `${encodeURIComponent(name)}=${encodeURIComponent(value)}`;
  cookie += `; path=${options?.path ?? "/"}`;
  cookie += `; SameSite=${options?.sameSite ?? "Lax"}`;
  if (options?.maxAge !== undefined) {
    cookie += `; Max-Age=${options.maxAge}`;
  }
  document.cookie = cookie;
}

/**
 * Supabase browser client for the login form only.
 *
 * When `rememberMe` is false, auth cookies are written without Max-Age so the
 * session ends when the browser closes. When true, the default persistent
 * cookie lifetime applies.
 */
export function createLoginClient(rememberMe: boolean) {
  const { url, anonKey } = getSupabaseEnv();

  if (rememberMe) {
    return createBrowserClient<Database>(url, anonKey, { isSingleton: false });
  }

  return createBrowserClient<Database>(url, anonKey, {
    isSingleton: false,
    cookies: {
      getAll() {
        return readDocumentCookies();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          if (!value) {
            writeDocumentCookie(name, value, {
              path: options?.path ?? "/",
              maxAge: options?.maxAge ?? 0,
              sameSite: normalizeSameSite(options?.sameSite),
            });
            return;
          }

          const sessionOptions = asSessionCookieOptions(options);
          writeDocumentCookie(name, value, {
            path: sessionOptions.path ?? "/",
            sameSite: normalizeSameSite(sessionOptions.sameSite),
          });
        });
      },
    },
  });
}
