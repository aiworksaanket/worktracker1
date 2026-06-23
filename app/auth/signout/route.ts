import { NextResponse } from "next/server";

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
  return NextResponse.redirect(new URL("/login", request.url), {
    status: 303,
  });
}
