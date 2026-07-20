import "server-only";

import { readFile } from "fs/promises";
import { isAbsolute, resolve } from "path";

/**
 * Google Sheet column mapping for the Tier-2 pacing workbook.
 * Headers are matched case-insensitively (exact match only); see detectHeaderRow().
 *
 * flightEnd is not imported — derived in lib/pacing/calculate.ts from
 * Went Live On + Total Flight (Days) − 1 day.
 */
export const PACING_COLUMN_ALIASES = {
  campaignName: ["campaign name"],
  flightStart: ["went live on"],
  flightDays: ["total flight (days)"],
  budget: ["budget"],
  amountSpent: ["amount spent"],
} as const;

/**
 * Sheet columns that exist for human reference only — never imported.
 * Pacing math uses Work Tracker's own engine, not these formulas.
 */
export const PACING_SHEET_CALCULATED_COLUMNS = [
  "Days Completed",
  "Daily Cap",
  "Current Per Day",
  "Pacing (%)",
  "Remaining Budget",
  "Total Spend (%)",
  "Days Remaining",
] as const;

/** Columns required for a successful import. */
export const PACING_REQUIRED_COLUMNS: PacingColumnKey[] = ["campaignName"];

/** Raw fields required for pacing calculations. */
export const PACING_RECOMMENDED_COLUMNS: PacingColumnKey[] = [
  "flightStart",
  "flightDays",
  "budget",
  "amountSpent",
];

export type PacingColumnKey = keyof typeof PACING_COLUMN_ALIASES;

/** Required pacing tactics (internal names). */
export const PACING_REQUIRED_TACTICS = [
  "Display",
  "Demand Gen",
  "Social",
  "YouTube",
] as const;

/**
 * Worksheet tab names that satisfy each required tactic.
 * The first name that exists in the workbook is used.
 */
export const PACING_WORKSHEET_NAMES_BY_TACTIC: Record<
  (typeof PACING_REQUIRED_TACTICS)[number],
  readonly string[]
> = {
  Display: ["Display"],
  "Demand Gen": ["Demand Gen", "DemandGen"],
  Social: ["Social"],
  YouTube: ["YouTube"],
};

/** @deprecated Prefer PACING_REQUIRED_TACTICS — kept for report labels. */
export const PACING_REQUIRED_WORKSHEETS = PACING_REQUIRED_TACTICS;

export function resolveWorksheetForTactic(
  tacticName: string,
  availableSheets: readonly string[]
): string | null {
  const candidates =
    PACING_WORKSHEET_NAMES_BY_TACTIC[
      tacticName as (typeof PACING_REQUIRED_TACTICS)[number]
    ] ?? [tacticName];
  return candidates.find((sheet) => availableSheets.includes(sheet)) ?? null;
}

/**
 * Production pacing spreadsheet (Tier-2 pacing report).
 * Override with PACING_SPREADSHEET_ID in .env.local / Vercel if needed.
 */
export const PACING_SPREADSHEET_ID_DEFAULT =
  "1RH8xUqLQCZzxJy7A-PtFfRzXKB3x7E98wIo2i7KOIGk";

export function getPacingSpreadsheetId(): string | null {
  const fromEnv = process.env.PACING_SPREADSHEET_ID?.trim();
  return fromEnv || null;
}

/**
 * Live Supabase sync is disabled until explicitly enabled.
 * Set PACING_LIVE_SYNC_ENABLED=true after validation succeeds.
 */
export function isPacingLiveSyncEnabled(): boolean {
  return process.env.PACING_LIVE_SYNC_ENABLED === "true";
}

export type GoogleCredentialsSource = "inline_json" | "credentials_file" | null;

/** Which credential method is configured (without loading secrets). */
export function getGoogleCredentialsSource(): GoogleCredentialsSource {
  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) return "inline_json";
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim()) {
    return "credentials_file";
  }
  return null;
}

function resolveCredentialsPath(pathValue: string): string {
  return isAbsolute(pathValue) ? pathValue : resolve(process.cwd(), pathValue);
}

/**
 * Load service-account credentials.
 *
 * Priority:
 * 1. GOOGLE_SERVICE_ACCOUNT_JSON — inline JSON string (typical on Vercel)
 * 2. GOOGLE_APPLICATION_CREDENTIALS — absolute or project-relative path to JSON file (typical locally)
 */
export async function loadGoogleServiceAccountCredentials(): Promise<Record<
  string,
  unknown
> | null> {
  const inline = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (inline) {
    try {
      return JSON.parse(inline) as Record<string, unknown>;
    } catch {
      throw new Error(
        "GOOGLE_SERVICE_ACCOUNT_JSON is set but is not valid JSON."
      );
    }
  }

  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (credentialsPath) {
    const resolved = resolveCredentialsPath(credentialsPath);
    try {
      const content = await readFile(resolved, "utf8");
      return JSON.parse(content) as Record<string, unknown>;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to read credentials file.";
      throw new Error(
        `Could not read GOOGLE_APPLICATION_CREDENTIALS at "${resolved}": ${message}`
      );
    }
  }

  return null;
}

export function isPacingSyncConfigured(): boolean {
  return Boolean(getPacingSpreadsheetId() && getGoogleCredentialsSource());
}

export function getPacingConfigSummary(): {
  spreadsheetId: string | null;
  credentialSource: GoogleCredentialsSource;
  liveSyncEnabled: boolean;
} {
  return {
    spreadsheetId: getPacingSpreadsheetId(),
    credentialSource: getGoogleCredentialsSource(),
    liveSyncEnabled: isPacingLiveSyncEnabled(),
  };
}
