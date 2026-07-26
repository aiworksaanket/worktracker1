/**
 * Shared primitive validators — pure functions, safe for client or server.
 * Server Actions remain the source of truth; clients may reuse for UX.
 */

export type ValidateOk<T> = { ok: true; value: T };
export type ValidateErr = { ok: false; error: string };
export type ValidateResult<T> = ValidateOk<T> | ValidateErr;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function ok<T>(value: T): ValidateOk<T> {
  return { ok: true, value };
}

export function err(error: string): ValidateErr {
  return { ok: false, error };
}

/** Trimmed non-empty string. */
export function requireTrimmed(
  raw: unknown,
  label = "Value"
): ValidateResult<string> {
  if (typeof raw !== "string") return err(`${label} is required.`);
  const value = raw.trim();
  if (!value) return err(`${label} is required.`);
  return ok(value);
}

/** Optional trimmed string → null when empty/whitespace. */
export function optionalTrimmed(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  return value.length > 0 ? value : null;
}

export function requireUuid(
  raw: unknown,
  label = "ID"
): ValidateResult<string> {
  if (typeof raw !== "string" || !UUID_RE.test(raw.trim())) {
    return err(`Invalid ${label}.`);
  }
  return ok(raw.trim());
}

export function requireUuidList(
  raw: unknown,
  label = "IDs"
): ValidateResult<string[]> {
  if (!Array.isArray(raw)) return err(`Invalid ${label}.`);
  const out: string[] = [];
  for (const item of raw) {
    const parsed = requireUuid(item, label);
    if (!parsed.ok) return parsed;
    out.push(parsed.value);
  }
  return ok(out);
}

/** Calendar date YYYY-MM-DD (no timezone conversion). */
export function requireDateKey(
  raw: unknown,
  label = "Date"
): ValidateResult<string> {
  if (typeof raw !== "string" || !DATE_RE.test(raw.trim())) {
    return err(`${label} must be a valid date (YYYY-MM-DD).`);
  }
  const value = raw.trim();
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return err(`${label} must be a valid date (YYYY-MM-DD).`);
  }
  return ok(value);
}

export function optionalDateKey(
  raw: unknown,
  label = "Date"
): ValidateResult<string | null> {
  if (raw === null || raw === undefined || raw === "") return ok(null);
  return requireDateKey(raw, label);
}

/** Ensure end >= start when both present. */
export function requireDateRange(
  start: string | null,
  end: string | null
): ValidateResult<{ startDate: string | null; endDate: string | null }> {
  if (start && end && end < start) {
    return err("End date must be on or after the start date.");
  }
  return ok({ startDate: start, endDate: end });
}

export function requireBoolean(
  raw: unknown,
  label = "Value"
): ValidateResult<boolean> {
  if (typeof raw !== "boolean") return err(`Invalid ${label}.`);
  return ok(raw);
}

/** Finite integer (e.g. sort_order). */
export function requireInteger(
  raw: unknown,
  label = "Value"
): ValidateResult<number> {
  if (typeof raw !== "number" || !Number.isInteger(raw) || !Number.isFinite(raw)) {
    return err(`Invalid ${label}.`);
  }
  return ok(raw);
}
