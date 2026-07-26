/**
 * Map PostgREST / Postgres errors to short user-facing messages.
 * Technical detail stays on the server (see failFromDb / serverLog).
 */

export type DbErrorLike = {
  message?: string;
  code?: string | null;
  details?: string | null;
  hint?: string | null;
};

const DEFAULT_FALLBACK = "Something went wrong. Please try again.";

function includesConstraint(
  error: DbErrorLike,
  fragment: string
): boolean {
  const haystack = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return haystack.includes(fragment.toLowerCase());
}

/** Safe message for UI / Server Action `error` fields. */
export function toUserFacingDbError(
  error: DbErrorLike | null | undefined,
  fallback: string = DEFAULT_FALLBACK
): string {
  if (!error) return fallback;

  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  // Unique violation
  if (code === "23505") {
    if (includesConstraint(error, "campaign_types")) {
      return "A campaign type with this name already exists.";
    }
    if (includesConstraint(error, "nameplates")) {
      return "A nameplate with this name already exists.";
    }
    if (includesConstraint(error, "languages")) {
      return "A language with this code already exists.";
    }
    if (includesConstraint(error, "campaigns")) {
      return "A campaign with this name already exists.";
    }
    return "This record already exists.";
  }

  // Foreign key
  if (code === "23503") {
    return "This change conflicts with related records. Refresh and try again.";
  }

  // Check / not-null
  if (code === "23514" || code === "23502") {
    return "Some required information is missing or invalid.";
  }

  // RLS / privilege
  if (code === "42501" || message.includes("permission") || message.includes("policy")) {
    return "You don’t have permission to perform this action.";
  }

  // Not found / single-row miss (PostgREST)
  if (code === "PGRST116") {
    return "The requested record was not found.";
  }

  // Network / fetch
  if (message.includes("fetch") || message.includes("network")) {
    return "Network error — check your connection and try again.";
  }

  // Missing RPC (migration not applied) — keep actionable but non-technical
  if (
    message.includes("could not find the function") ||
    message.includes("delete_campaign_cascade") ||
    message.includes("delete_nameplate_cascade")
  ) {
    return "A required database update is missing. Ask an admin to apply the latest schema.";
  }

  return fallback;
}
