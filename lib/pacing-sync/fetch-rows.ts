import { deriveFlightEnd } from "@/lib/pacing/calculate";
import {
  detectHeaderRow,
  resolveColumnIndex,
} from "@/lib/pacing-sync/column-headers";
import { getGoogleSheetsClient } from "@/lib/pacing-sync/google-auth";
import {
  PACING_REQUIRED_TACTICS,
  resolveWorksheetForTactic,
} from "@/lib/pacing-sync/config";

/** Raw campaign fields imported from the pacing workbook (source of truth). */
export type RawSheetRow = {
  externalRowKey: string;
  sheetName: string;
  rowNumber: number;
  campaignName: string;
  budget: number;
  amountSpent: number;
  flightStart: string | null;
  flightDays: number;
  /** Derived: Went Live On + Total Flight (Days) − 1 day. */
  flightEnd: string | null;
  rawPayload: Record<string, string>;
};

function parseNumber(value: string): number {
  const cleaned = value.replace(/[$,\s%]/g, "").trim();
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

const MONTH_INDEX: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/**
 * Parse a Google Sheet calendar date into YYYY-MM-DD without timezone shifts.
 * Campaign flight dates are calendar labels, not timestamps.
 */
export function parseDateCell(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  // Already ISO calendar date.
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // 01-Jul-2026 / 1-Jul-2026 / 01/Jul/2026
  const dMonY = trimmed.match(
    /^(\d{1,2})[-\/.\s]+([A-Za-z]{3})[-\/.\s]+(\d{4})$/
  );
  if (dMonY) {
    const mon = MONTH_INDEX[dMonY[2].toLowerCase()];
    if (!mon) return null;
    const day = dMonY[1].padStart(2, "0");
    return `${dMonY[3]}-${mon}-${day}`;
  }

  // Jul-01-2026 / Jul 1, 2026 / Jul 01 2026
  const monDY = trimmed.match(
    /^([A-Za-z]{3})[-\/.\s]+(\d{1,2}),?[-\/.\s]+(\d{4})$/
  );
  if (monDY) {
    const mon = MONTH_INDEX[monDY[1].toLowerCase()];
    if (!mon) return null;
    const day = monDY[2].padStart(2, "0");
    return `${monDY[3]}-${mon}-${day}`;
  }

  // 2026/07/01 or 2026.07.01
  const ymd = trimmed.match(/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/);
  if (ymd) {
    return `${ymd[1]}-${ymd[2].padStart(2, "0")}-${ymd[3].padStart(2, "0")}`;
  }

  return null;
}

async function getSheetsClient() {
  const { sheets, spreadsheetId } = await getGoogleSheetsClient();
  return { sheets, spreadsheetId };
}

export async function fetchTacticSheetRows(
  sheetName: string
): Promise<RawSheetRow[]> {
  const { sheets, spreadsheetId } = await getSheetsClient();
  const response = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: `'${sheetName}'!A:Z`,
  });

  const values = response.data.values ?? [];
  if (values.length < 2) return [];

  const { headerRowIndex, headers } = detectHeaderRow(values);
  const nameIdx = resolveColumnIndex(headers, "campaignName");
  const budgetIdx = resolveColumnIndex(headers, "budget");
  const spentIdx = resolveColumnIndex(headers, "amountSpent");
  const startIdx = resolveColumnIndex(headers, "flightStart");
  const daysIdx = resolveColumnIndex(headers, "flightDays");

  if (nameIdx === -1) {
    throw new Error(
      `Sheet "${sheetName}" is missing a Campaign Name column. Found headers: ${headers.join(", ")}`
    );
  }

  const rows: RawSheetRow[] = [];
  for (let i = headerRowIndex + 1; i < values.length; i++) {
    const line = values[i] as string[];
    const campaignName = String(line[nameIdx] ?? "").trim();
    if (!campaignName) continue;

    const rawPayload: Record<string, string> = {};
    headers.forEach((h, col) => {
      rawPayload[h] = String(line[col] ?? "");
    });

    const flightStart =
      startIdx >= 0 ? parseDateCell(String(line[startIdx] ?? "")) : null;
    const flightDays =
      daysIdx >= 0 ? parseNumber(String(line[daysIdx] ?? "")) : 0;
    const flightEnd = deriveFlightEnd(flightStart, flightDays);

    rows.push({
      externalRowKey: `${spreadsheetId}:${sheetName}:${i + 1}`,
      sheetName,
      rowNumber: i + 1,
      campaignName,
      budget: budgetIdx >= 0 ? parseNumber(String(line[budgetIdx] ?? "")) : 0,
      amountSpent: spentIdx >= 0 ? parseNumber(String(line[spentIdx] ?? "")) : 0,
      flightStart,
      flightDays,
      flightEnd,
      rawPayload,
    });
  }
  return rows;
}

export async function fetchAllTacticSheetRows(): Promise<RawSheetRow[]> {
  const { sheets, spreadsheetId } = await getGoogleSheetsClient();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties.title",
  });
  const availableSheets =
    meta.data.sheets
      ?.map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t)) ?? [];

  const all: RawSheetRow[] = [];
  const warnings: string[] = [];

  for (const tacticName of PACING_REQUIRED_TACTICS) {
    const sheetName = resolveWorksheetForTactic(tacticName, availableSheets);
    if (!sheetName) {
      warnings.push(`No worksheet found for tactic "${tacticName}"`);
      continue;
    }
    try {
      const rows = await fetchTacticSheetRows(sheetName);
      all.push(...rows);
    } catch (err) {
      warnings.push(
        err instanceof Error ? err.message : `Failed to read sheet ${sheetName}`
      );
    }
  }

  if (all.length === 0 && warnings.length > 0) {
    throw new Error(warnings.join("; "));
  }
  return all;
}
