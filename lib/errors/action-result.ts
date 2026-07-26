import "server-only";

import { AuthorizationError } from "@/lib/auth";
import {
  type DbErrorLike,
  toUserFacingDbError,
} from "@/lib/errors/map-db-error";
import { logServerError, type ServerLogContext } from "@/lib/logging/server-log";

/**
 * Standard Server Action result shape used across Campaign Builder, Types,
 * Timeline, and cascade helpers.
 */
export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

export type ActionFailure = Extract<ActionResult, { ok: false }>;

export function actionOk(id?: string): ActionResult {
  return id ? { ok: true, id } : { ok: true };
}

export function actionFail(error: string): ActionFailure {
  return { ok: false, error };
}

/** Map thrown errors (auth / unexpected) to a safe client message. */
export function toCaughtActionFailure(
  error: unknown,
  context: ServerLogContext,
  fallback = "Something went wrong. Please try again."
): ActionFailure {
  if (error instanceof AuthorizationError) {
    return actionFail(error.message);
  }
  logServerError(fallback, context, error);
  return actionFail(fallback);
}

/**
 * Log a PostgREST/DB error server-side and return a user-safe ActionFailure.
 * Does not change control flow beyond sanitizing the message.
 */
export function failFromDb(
  error: DbErrorLike | null | undefined,
  context: ServerLogContext,
  fallback?: string
): ActionFailure {
  const message = toUserFacingDbError(error, fallback);
  logServerError(message, context, error);
  return actionFail(message);
}
