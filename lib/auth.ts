import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/types/database";

/**
 * Server-side authentication / authorization helpers (Data Access Layer).
 *
 * These run ONLY on the server and are the source of truth for permission
 * checks. UI-level role gating is a UX convenience; every sensitive Server
 * Action must independently re-verify the caller here, because Server Actions
 * are reachable via direct POST requests, not just through the app UI.
 */

export type SessionProfile = {
  userId: string;
  profile: Profile;
};

/**
 * Resolves the current authenticated user and their profile row.
 * Cached per-request so repeated calls within one render/action are cheap.
 * Returns null when there is no valid session or no profile row.
 */
export const getSessionProfile = cache(async (): Promise<SessionProfile | null> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single<Profile>();

  if (!profile) return null;

  return { userId: user.id, profile };
});

/** Error thrown when the caller is not allowed to perform an action. */
export class AuthorizationError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/** Require any authenticated user with a profile. Throws otherwise. */
export async function requireUser(): Promise<SessionProfile> {
  const session = await getSessionProfile();
  if (!session) throw new AuthorizationError("You must be signed in.");
  return session;
}

/** Require an admin user. Throws AuthorizationError for team users / guests. */
export async function requireAdmin(): Promise<SessionProfile> {
  const session = await getSessionProfile();
  if (!session) throw new AuthorizationError("You must be signed in.");
  if (session.profile.role !== "admin") {
    throw new AuthorizationError("Admin access is required.");
  }
  return session;
}

/** Convenience boolean for read-only UI gating in Server Components. */
export async function isAdmin(): Promise<boolean> {
  const session = await getSessionProfile();
  return session?.profile.role === "admin";
}
