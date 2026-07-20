import {
  detectHeaderRow,
  PACING_HEADER_SCAN_ROWS,
  resolveColumnHeader,
} from "@/lib/pacing-sync/column-headers";
import {
  PACING_COLUMN_ALIASES,
  PACING_RECOMMENDED_COLUMNS,
  PACING_REQUIRED_COLUMNS,
  PACING_REQUIRED_TACTICS,
  resolveWorksheetForTactic,
  type PacingColumnKey,
} from "@/lib/pacing-sync/config";
import { getGoogleSheetsClient } from "@/lib/pacing-sync/google-auth";

export type ColumnMappingReport = {
  key: PacingColumnKey;
  label: string;
  required: boolean;
  found: boolean;
  matchedHeader: string | null;
  acceptedAliases: readonly string[];
};

export type WorksheetValidationReport = {
  sheetName: string;
  exists: boolean;
  headerRowNumber: number;
  headerRow: string[];
  columnMappings: ColumnMappingReport[];
  missingRequired: PacingColumnKey[];
  missingRecommended: PacingColumnKey[];
  dataRowCount: number;
};

export type PacingConnectionValidationReport = {
  ok: boolean;
  spreadsheetId: string;
  spreadsheetTitle: string | null;
  spreadsheetUrl: string;
  requiredWorksheets: readonly string[];
  detectedWorksheets: string[];
  missingWorksheets: string[];
  worksheets: WorksheetValidationReport[];
  errors: string[];
  warnings: string[];
};

function nonEmptyHeaderCount(headers: string[]): number {
  return headers.filter(Boolean).length;
}

function buildColumnMappings(headers: string[]): ColumnMappingReport[] {
  const keys = Object.keys(PACING_COLUMN_ALIASES) as PacingColumnKey[];
  return keys.map((key) => ({
    key,
    label: key,
    required: PACING_REQUIRED_COLUMNS.includes(key),
    found: resolveColumnHeader(headers, key) !== null,
    matchedHeader: resolveColumnHeader(headers, key),
    acceptedAliases: PACING_COLUMN_ALIASES[key],
  }));
}

/**
 * Read-only validation: authenticate, open spreadsheet, inspect worksheets and headers.
 * Does not read campaign rows for import and does not write to Supabase.
 */
export async function validatePacingGoogleSheetConnection(): Promise<PacingConnectionValidationReport> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const { sheets, spreadsheetId } = await getGoogleSheetsClient();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "properties.title,sheets.properties.title",
  });

  const spreadsheetTitle = meta.data.properties?.title ?? null;
  const detectedWorksheets =
    meta.data.sheets
      ?.map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t)) ?? [];

  const missingWorksheets = PACING_REQUIRED_TACTICS.filter(
    (tactic) => !resolveWorksheetForTactic(tactic, detectedWorksheets)
  );

  if (missingWorksheets.length > 0) {
    errors.push(
      `Missing required worksheet(s) for tactic(s): ${missingWorksheets.join(", ")}`
    );
  }

  const worksheetReports: WorksheetValidationReport[] = [];

  for (const tacticName of PACING_REQUIRED_TACTICS) {
    const sheetName = resolveWorksheetForTactic(tacticName, detectedWorksheets);
    const exists = Boolean(sheetName);
    if (!exists) {
      worksheetReports.push({
        sheetName: tacticName,
        exists: false,
        headerRowNumber: 0,
        headerRow: [],
        columnMappings: buildColumnMappings([]),
        missingRequired: [...PACING_REQUIRED_COLUMNS],
        missingRecommended: [...PACING_RECOMMENDED_COLUMNS],
        dataRowCount: 0,
      });
      continue;
    }

    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${sheetName}'!1:${PACING_HEADER_SCAN_ROWS}`,
      majorDimension: "ROWS",
    });

    const rows = response.data.values ?? [];
    const { headerRowIndex, headers: headerRow } = detectHeaderRow(rows);
    const headerRowNumber = headerRowIndex + 1;

    if (headerRow.length === 0) {
      errors.push(`Worksheet "${sheetName}" has an empty header row.`);
    } else if (nonEmptyHeaderCount(headerRow) < 2) {
      warnings.push(
        `Worksheet "${sheetName}" header row (row ${headerRowNumber}) may be a title row — only one column detected.`
      );
    }

    const columnMappings = buildColumnMappings(headerRow);
    const missingRequired = PACING_REQUIRED_COLUMNS.filter(
      (key) => resolveColumnHeader(headerRow, key) === null
    );
    const missingRecommended = PACING_RECOMMENDED_COLUMNS.filter(
      (key) => resolveColumnHeader(headerRow, key) === null
    );

    if (missingRequired.length > 0) {
      errors.push(
        `Worksheet "${sheetName}" is missing required column(s): ${missingRequired.join(", ")}`
      );
    }
    if (missingRecommended.length > 0) {
      warnings.push(
        `Worksheet "${sheetName}" is missing recommended column(s): ${missingRecommended.join(", ")}`
      );
    }

    const dataResponse = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range: `'${sheetName}'!A:A`,
    });
    const dataRowCount = Math.max(
      0,
      (dataResponse.data.values?.length ?? headerRowNumber) - headerRowNumber
    );

    worksheetReports.push({
      sheetName: `${tacticName} (${sheetName})`,
      exists: true,
      headerRowNumber,
      headerRow,
      columnMappings,
      missingRequired,
      missingRecommended,
      dataRowCount,
    });
  }

  return {
    ok: errors.length === 0,
    spreadsheetId,
    spreadsheetTitle,
    spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
    requiredWorksheets: [...PACING_REQUIRED_TACTICS],
    detectedWorksheets,
    missingWorksheets,
    worksheets: worksheetReports,
    errors,
    warnings,
  };
}
