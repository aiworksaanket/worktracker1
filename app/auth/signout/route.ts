import { NextResponse } from "next/server";

import { SESSION_ONLY_COOKIE } from "@/lib/auth/remember-me";
import { createClient } from "@/lib/supabase/server";

/**
 * Sign-out Route Handler.
 *
 * Runs on the server so the Supabase session cookie is properly cleared, then
 * redirects to the login page. Triggered by the logout form (POST), which
 * works even without client-side JavaScript.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();

  // 303 forces a GET on the redirect target after the POST.
  const response = NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
  response.cookies.set(SESSION_ONLY_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
