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

function parseDateCell(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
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
