import "server-only";

/**
 * Lightweight structured logging for production readiness.
 *
 * No external sink yet — writes JSON lines to the server console so Vercel /
 * host logs capture them. Swap the sink later (Datadog, Axiom, etc.) without
 * changing call sites.
 *
 * Recommended fields (when available):
 * - action, userId, campaignId, campaignTypeId, viewSlug
 * - success / level, timestamp, errorCode, message
 */

export type ServerLogContext = {
  action: string;
  userId?: string | null;
  campaignId?: string | null;
  campaignTypeId?: string | null;
  viewSlug?: string | null;
  success?: boolean;
  errorCode?: string | null;
  meta?: Record<string, unknown>;
};

type LogLevel = "info" | "warn" | "error";

function serializeError(error: unknown): Record<string, unknown> | undefined {
  if (!error) return undefined;
  if (typeof error === "object" && error !== null) {
    const e = error as {
      message?: string;
      code?: string;
      details?: string;
      hint?: string;
      stack?: string;
      name?: string;
    };
    return {
      name: e.name,
      message: e.message,
      code: e.code,
      details: e.details,
      hint: e.hint,
      // Stack only in non-production to keep prod logs smaller / safer
      ...(process.env.NODE_ENV !== "production" && e.stack
        ? { stack: e.stack }
        : {}),
    };
  }
  return { message: String(error) };
}

function write(
  level: LogLevel,
  message: string,
  context: ServerLogContext,
  error?: unknown
): void {
  const payload = {
    ts: new Date().toISOString(),
    level,
    message,
    ...context,
    ...(error !== undefined ? { error: serializeError(error) } : {}),
  };

  const line = JSON.stringify(payload);
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export function serverLogInfo(
  message: string,
  context: ServerLogContext
): void {
  write("info", message, { ...context, success: context.success ?? true });
}

export function serverLogWarn(
  message: string,
  context: ServerLogContext
): void {
  write("warn", message, context);
}

export function logServerError(
  message: string,
  context: ServerLogContext,
  error?: unknown
): void {
  const errorCode =
    context.errorCode ??
    (typeof error === "object" &&
    error &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : null);

  write(
    "error",
    message,
    { ...context, success: false, errorCode },
    error
  );
}
