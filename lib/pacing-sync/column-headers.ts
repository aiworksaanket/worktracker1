import {
  PACING_COLUMN_ALIASES,
  type PacingColumnKey,
} from "@/lib/pacing-sync/config";

/** Scan this many top rows when locating the header row. */
export const PACING_HEADER_SCAN_ROWS = 20;

export function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function headerMatchesAlias(header: string, alias: string): boolean {
  return normalizeHeader(header) === normalizeHeader(alias);
}

export function resolveColumnHeader(
  headers: string[],
  key: PacingColumnKey
): string | null {
  const aliases = PACING_COLUMN_ALIASES[key];
  for (const header of headers) {
    if (aliases.some((alias) => headerMatchesAlias(header, alias))) {
      return header;
    }
  }
  return null;
}

export function resolveColumnIndex(
  headers: string[],
  key: PacingColumnKey
): number {
  const aliases = PACING_COLUMN_ALIASES[key];
  for (let i = 0; i < headers.length; i++) {
    const header = headers[i] ?? "";
    if (aliases.some((alias) => headerMatchesAlias(header, alias))) {
      return i;
    }
  }
  return -1;
}

function countMatchedColumns(headers: string[]): number {
  const keys = Object.keys(PACING_COLUMN_ALIASES) as PacingColumnKey[];
  return keys.filter((key) => resolveColumnHeader(headers, key) !== null).length;
}

function normalizeRow(row: unknown): string[] {
  return (row as string[] | undefined)?.map((cell) => String(cell ?? "").trim()) ?? [];
}

function nonEmptyCellCount(row: string[]): number {
  return row.filter(Boolean).length;
}

/**
 * Pacing worksheets often have a title row (merged cell) before column headers.
 * Pick the row in the first N lines with the strongest column-alias match.
 */
export function detectHeaderRow(
  rows: unknown[][]
): { headerRowIndex: number; headers: string[] } {
  const scanLimit = Math.min(rows.length, PACING_HEADER_SCAN_ROWS);
  let bestIndex = 0;
  let bestScore = 0;

  for (let i = 0; i < scanLimit; i++) {
    const row = normalizeRow(rows[i]);
    if (nonEmptyCellCount(row) < 2) continue;

    const score = countMatchedColumns(row);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  const headers = normalizeRow(rows[bestIndex]);
  return { headerRowIndex: bestIndex, headers };
}
