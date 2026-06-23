import type { NextRequest } from "next/server";

import { updateSession } from "@/lib/supabase/proxy";

/**
 * Next.js 16 Proxy entrypoint (replaces `middleware.ts`).
 *
 * The named `proxy` export runs in the nodejs runtime before matched requests
 * complete. It delegates to `updateSession` to refresh the Supabase session
 * cookie and gate access to protected routes.
 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  /**
   * Run on all routes except static assets and image files. Auth checks still
   * happen for `/login` and `/auth/*` inside `updateSession`, which treats
   * them as public.
   */
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
