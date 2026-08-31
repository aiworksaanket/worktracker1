import "server-only";

import type { sheets_v4 } from "googleapis";

import {
  CAMPAIGN_STATUS_COLUMN_HEADER_FILL,
  CAMPAIGN_STATUS_EXCEL_FILL,
  CAMPAIGN_STATUS_HEADER_FILL,
  CAMPAIGN_STATUS_LEGEND,
  CAMPAIGN_STATUS_LEGEND_HEADER_FILL,
} from "@/lib/campaign-status/colors";
import {
  buildTabGrid,
  cellA1,
  columnLetter,
  computeStructureSignature,
  rangeWithSheet,
  type PlacedBlock,
} from "@/lib/campaign-status/sheet-layout";
import type {
  StructureEntry,
  StructureShape,
} from "@/lib/campaign-status/structure-diff";
import {
  buildCampaignStatusSummary,
  EVERGREEN_SUMMARY_LABEL,
  type CampaignStatusSummary,
  type CampaignStatusSummaryRow,
} from "@/lib/campaign-status/summary";
import {
  campaignStatusSheetTitle,
  campaignStatusSummaryTitle,
} from "@/lib/campaign-status/sheet-naming";
import type {
  CampaignStatusBlock,
  CampaignStatusSheet,
  CampaignStatusTab,
} from "@/lib/campaign-status/types";
import {
  getSheetShareDomain,
  getSheetShareEmails,
  getSheetShareMode,
  getSheetsWriteClient,
  type SheetShareMode,
} from "@/lib/google/sheets-client";

const HEADER_MARKER = "Language / Nameplate";
const DEFAULT_COLUMN_WIDTH = 130;

/** Summary is always the first worksheet. */
const SUMMARY_TAB_TITLE = "Summary";
const SUMMARY_HEADERS = ["S. No.", "Tactics", "Assets In-market Timeline"];
/** 0-based row indices for the Summary layout (title, gap, header, data). */
const SUMMARY_TITLE_ROW = 0;
const SUMMARY_HEADER_ROW = 2;
const SUMMARY_DATA_ROW = 3;
const SUMMARY_COL_WIDTHS = [90, 300, 240];

type Color = { red: number; green: number; blue: number };

/** Parse an ARGB/RGB hex ("FFC6EFCE" or "C6EFCE") into a Google color (0..1). */
function hexColor(hex: string): Color {
  const clean = hex.length === 8 ? hex.slice(2) : hex;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return { red: r, green: g, blue: b };
}

const WHITE: Color = { red: 1, green: 1, blue: 1 };
const BLACK: Color = { red: 0, green: 0, blue: 0 };

/** Date number format matching the on-page display, e.g. "Jul-10". */
const DATE_PATTERN = "mmm-dd";

/** Convert YYYY-MM-DD to a Google Sheets serial number (days since 1899-12-30). */
function dateToSerial(iso: string): number | null {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const utc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((utc - epoch) / 86_400_000);
}

function solidBorder(): sheets_v4.Schema$Border {
  return { style: "SOLID", color: BLACK };
}

function allBorders(): {
  top: sheets_v4.Schema$Border;
  bottom: sheets_v4.Schema$Border;
  left: sheets_v4.Schema$Border;
  right: sheets_v4.Schema$Border;
} {
  return {
    top: solidBorder(),
    bottom: solidBorder(),
    left: solidBorder(),
    right: solidBorder(),
  };
}

// --- Cell builders (mirror the Excel export styling) ---

function titleCell(text: string): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: text ? { stringValue: text } : {},
    userEnteredFormat: {
      backgroundColor: hexColor(CAMPAIGN_STATUS_HEADER_FILL),
      horizontalAlignment: "LEFT",
      verticalAlignment: "MIDDLE",
      textFormat: { bold: true, foregroundColor: WHITE, fontSize: 11 },
      borders: allBorders(),
    },
  };
}

function headerCell(text: string): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: { stringValue: text },
    userEnteredFormat: {
      backgroundColor: hexColor(CAMPAIGN_STATUS_COLUMN_HEADER_FILL),
      horizontalAlignment: "CENTER",
      verticalAlignment: "MIDDLE",
      textFormat: { bold: true, foregroundColor: WHITE, fontSize: 10 },
      borders: allBorders(),
    },
  };
}

function languageLabelCell(text: string): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: { stringValue: text },
    userEnteredFormat: {
      backgroundColor: WHITE,
      horizontalAlignment: "CENTER",
      verticalAlignment: "MIDDLE",
      textFormat: { bold: true, foregroundColor: BLACK, fontSize: 10 },
      borders: allBorders(),
    },
  };
}

/**
 * Data cell. Dated (live) cells are written as REAL dates with a calendar
 * data-validation so the client can pick a date in Google Sheets; the number
 * format ("mmm-dd") keeps the on-page look. Pending cells are left BLANK with
 * the same calendar picker so the client can pick a date on them too — the
 * pending background band still marks them as pending.
 *
 * Note: the sheet is an output copy — a date the client edits here is not read
 * back into WorkTracker and is overwritten on the next sync.
 */
function dataCell(block: CampaignStatusBlock, lang: string, np: string): sheets_v4.Schema$CellData {
  const cell = block.cells[lang]?.[np];
  const band = cell?.colorBand ?? "pending";
  const baseFormat: sheets_v4.Schema$CellFormat = {
    backgroundColor: hexColor(CAMPAIGN_STATUS_EXCEL_FILL[band]),
    horizontalAlignment: "CENTER",
    verticalAlignment: "MIDDLE",
    textFormat: { fontSize: 10, foregroundColor: BLACK },
    borders: allBorders(),
  };

  const serial = cell?.goLiveDate ? dateToSerial(cell.goLiveDate) : null;
  if (cell?.status === "live" && serial != null) {
    return {
      userEnteredValue: { numberValue: serial },
      userEnteredFormat: {
        ...baseFormat,
        numberFormat: { type: "DATE", pattern: DATE_PATTERN },
      },
      dataValidation: {
        condition: { type: "DATE_IS_VALID" },
        strict: false,
        showCustomUi: true,
      },
    };
  }

  // Pending cell: intentionally BLANK (no "Pending" text) with a date calendar
  // picker so the client can pick a go-live date directly in the sheet. Literal
  // "Pending" text under a DATE_IS_VALID rule would show an "Invalid: input must
  // be a valid date" triangle; a blank cell validates cleanly. The pending
  // background band (baseFormat) still marks the cell as pending, and the
  // Summary tab continues to show "Pending". Omitting userEnteredValue while the
  // field mask includes it clears any prior text on re-sync.
  return {
    userEnteredFormat: {
      ...baseFormat,
      numberFormat: { type: "DATE", pattern: DATE_PATTERN },
    },
    dataValidation: {
      condition: { type: "DATE_IS_VALID" },
      strict: false,
      showCustomUi: true,
    },
  };
}

// --- Request builders ---

function legendRequests(sheetId: number): sheets_v4.Schema$Request[] {
  const rows: sheets_v4.Schema$RowData[] = [];
  // Header row (mint), spanning 2 columns.
  rows.push({
    values: [
      {
        userEnteredValue: { stringValue: "Legend" },
        userEnteredFormat: {
          backgroundColor: hexColor(CAMPAIGN_STATUS_LEGEND_HEADER_FILL),
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
          textFormat: { bold: true, fontSize: 11, foregroundColor: BLACK },
          borders: allBorders(),
        },
      },
      {
        userEnteredFormat: {
          backgroundColor: hexColor(CAMPAIGN_STATUS_LEGEND_HEADER_FILL),
          borders: allBorders(),
        },
      },
    ],
  });
  for (const item of CAMPAIGN_STATUS_LEGEND) {
    rows.push({
      values: [
        {
          userEnteredFormat: {
            backgroundColor: hexColor(CAMPAIGN_STATUS_EXCEL_FILL[item.band]),
            borders: allBorders(),
          },
        },
        {
          userEnteredValue: { stringValue: item.description },
          userEnteredFormat: {
            horizontalAlignment: "LEFT",
            verticalAlignment: "MIDDLE",
            textFormat: { bold: true, fontSize: 10, foregroundColor: BLACK },
            borders: allBorders(),
          },
        },
      ],
    });
  }
  return [
    {
      updateCells: {
        rows,
        fields: "userEnteredValue,userEnteredFormat",
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
      },
    },
    {
      mergeCells: {
        mergeType: "MERGE_ALL",
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: 2,
        },
      },
    },
  ];
}

/** Data-region rows (nameplate columns only) for one block. */
function blockDataRows(block: CampaignStatusBlock): sheets_v4.Schema$RowData[] {
  return block.languageRows.map((lang) => ({
    values: block.nameplateColumns.map((np) => dataCell(block, lang, np)),
  }));
}

/** Data-only updateCells for one placed block (never touches structure). */
function blockDataRequest(
  sheetId: number,
  placed: PlacedBlock
): sheets_v4.Schema$Request {
  return {
    updateCells: {
      rows: blockDataRows(placed.block),
      fields: "userEnteredValue,userEnteredFormat,dataValidation",
      start: {
        sheetId,
        rowIndex: placed.dataStartRow - 1,
        columnIndex: placed.dataStartCol - 1,
      },
    },
  };
}

/** Full structural + data content for one placed block (title, header, grid). */
function blockContentRequests(
  sheetId: number,
  placed: PlacedBlock,
  mergeTitle: boolean
): sheets_v4.Schema$Request[] {
  const { block, titleRow, headerRow, startCol, colCount } = placed;
  const requests: sheets_v4.Schema$Request[] = [];

  // Title row (colored across the full width; text only in the first cell).
  requests.push({
    updateCells: {
      rows: [
        {
          values: Array.from({ length: colCount }, (_, i) =>
            titleCell(i === 0 ? block.title : "")
          ),
        },
      ],
      fields: "userEnteredValue,userEnteredFormat",
      start: { sheetId, rowIndex: titleRow - 1, columnIndex: startCol - 1 },
    },
  });
  if (mergeTitle) {
    requests.push({
      mergeCells: {
        mergeType: "MERGE_ALL",
        range: {
          sheetId,
          startRowIndex: titleRow - 1,
          endRowIndex: titleRow,
          startColumnIndex: startCol - 1,
          endColumnIndex: startCol - 1 + colCount,
        },
      },
    });
  }

  // Header row: "Language / Nameplate" + nameplate columns.
  requests.push({
    updateCells: {
      rows: [
        {
          values: [
            headerCell(HEADER_MARKER),
            ...block.nameplateColumns.map((np) => headerCell(np)),
          ],
        },
      ],
      fields: "userEnteredValue,userEnteredFormat",
      start: { sheetId, rowIndex: headerRow - 1, columnIndex: startCol - 1 },
    },
  });

  // Data rows: language label + status cells (dated cells get a date picker).
  requests.push({
    updateCells: {
      rows: block.languageRows.map((lang) => ({
        values: [
          languageLabelCell(lang),
          ...block.nameplateColumns.map((np) => dataCell(block, lang, np)),
        ],
      })),
      fields: "userEnteredValue,userEnteredFormat,dataValidation",
      start: {
        sheetId,
        rowIndex: placed.dataStartRow - 1,
        columnIndex: startCol - 1,
      },
    },
  });

  return requests;
}

/** Full content for one tab: legend + all blocks + column widths. */
function tabContentRequests(
  sheetId: number,
  tab: CampaignStatusTab,
  mergeTitles: boolean
): sheets_v4.Schema$Request[] {
  const grid = buildTabGrid(tab);
  const requests: sheets_v4.Schema$Request[] = [
    // Plain-paper look: hide the default worksheet gridlines. Cell borders on
    // the app-owned grid still show; empty areas read as blank paper.
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { hideGridlines: true } },
        fields: "gridProperties.hideGridlines",
      },
    },
    // Paint the WHOLE worksheet white (not just the table area). The tables
    // below overwrite their own cells with header/status colors.
    {
      repeatCell: {
        range: { sheetId },
        cell: { userEnteredFormat: { backgroundColor: WHITE } },
        fields: "userEnteredFormat.backgroundColor",
      },
    },
    ...legendRequests(sheetId),
  ];
  for (const placed of grid.blocks) {
    requests.push(...blockContentRequests(sheetId, placed, mergeTitles));
  }
  requests.push({
    updateDimensionProperties: {
      range: {
        sheetId,
        dimension: "COLUMNS",
        startIndex: 0,
        endIndex: Math.max(grid.colCount, 2),
      },
      properties: { pixelSize: DEFAULT_COLUMN_WIDTH },
      fields: "pixelSize",
    },
  });
  return requests;
}

// --- Summary tab (first worksheet) ---

function summaryTitleCell(text: string): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: { stringValue: text },
    userEnteredFormat: {
      backgroundColor: WHITE,
      horizontalAlignment: "CENTER",
      verticalAlignment: "MIDDLE",
      textFormat: { bold: true, fontSize: 14, foregroundColor: BLACK },
    },
  };
}

function summaryHeaderCell(text: string): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: { stringValue: text },
    userEnteredFormat: {
      backgroundColor: hexColor(CAMPAIGN_STATUS_HEADER_FILL),
      horizontalAlignment: "CENTER",
      verticalAlignment: "MIDDLE",
      textFormat: { bold: true, fontSize: 11, foregroundColor: WHITE },
      borders: allBorders(),
    },
  };
}

function summaryBodyCell(
  text: string,
  align: "CENTER" | "LEFT"
): sheets_v4.Schema$CellData {
  return {
    userEnteredValue: { stringValue: text },
    userEnteredFormat: {
      backgroundColor: WHITE,
      horizontalAlignment: align,
      verticalAlignment: "MIDDLE",
      textFormat: { fontSize: 10, foregroundColor: BLACK },
      borders: allBorders(),
    },
  };
}

/**
 * Manual (Evergreen) date cell: a real date value with a calendar picker so the
 * client can adjust it in the sheet. Defaults to the 1st of the campaign month.
 */
function summaryManualDateCell(iso: string): sheets_v4.Schema$CellData {
  const base: sheets_v4.Schema$CellFormat = {
    backgroundColor: WHITE,
    horizontalAlignment: "CENTER",
    verticalAlignment: "MIDDLE",
    textFormat: { fontSize: 10, foregroundColor: BLACK },
    borders: allBorders(),
  };
  const validation: sheets_v4.Schema$DataValidationRule = {
    condition: { type: "DATE_IS_VALID" },
    strict: false,
    showCustomUi: true,
  };
  const serial = dateToSerial(iso);
  if (serial == null) {
    return {
      userEnteredValue: { stringValue: iso },
      userEnteredFormat: base,
      dataValidation: validation,
    };
  }
  return {
    userEnteredValue: { numberValue: serial },
    userEnteredFormat: { ...base, numberFormat: { type: "DATE", pattern: DATE_PATTERN } },
    dataValidation: validation,
  };
}

/** Column letter (A1) of the "Assets In-market Timeline" date column. */
const SUMMARY_DATE_COL_LETTER = columnLetter(SUMMARY_HEADERS.length);

/**
 * True when the sheet's Evergreen row already carries a REAL date (a numeric
 * serial), i.e. a seeded default or a client-picked date that must be preserved.
 *
 * Matched by row LABEL (not a fixed cell) and read UNFORMATTED so text like
 * "Pending" (a stale value left over when the Evergreen row was first inserted
 * into an existing Summary) is NOT mistaken for a manual date — in that case we
 * still write the day-1 default.
 */
async function evergreenDateAlreadyPresent(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  summary: CampaignStatusSummary
): Promise<boolean> {
  if (!summary.rows.some((r) => r.manual)) return false;
  const firstDataRow = SUMMARY_DATA_ROW + 1; // 1-based
  const lastRow = firstDataRow + summary.rows.length + 10;
  const range = `'${SUMMARY_TAB_TITLE}'!B${firstDataRow}:${SUMMARY_DATE_COL_LETTER}${lastRow}`;
  try {
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
      valueRenderOption: "UNFORMATTED_VALUE",
    });
    for (const row of res.data.values ?? []) {
      const label = String(row?.[0] ?? "").trim();
      // A real date renders as a number (serial); "Pending"/blank do not.
      if (label === EVERGREEN_SUMMARY_LABEL) return typeof row?.[1] === "number";
    }
    return false;
  } catch {
    return false;
  }
}

/** Cells for one Summary data row. Manual rows may skip the date to preserve edits. */
function summaryRowCells(
  row: CampaignStatusSummaryRow,
  writeManualDate: boolean
): sheets_v4.Schema$CellData[] {
  const head = [
    summaryBodyCell(String(row.index), "CENTER"),
    summaryBodyCell(row.tactic, "LEFT"),
  ];
  if (row.manual) {
    // Preserve a client-edited date: write only S. No. + label, leave date as-is.
    if (!writeManualDate || !row.goLiveDate) return head;
    return [...head, summaryManualDateCell(row.goLiveDate)];
  }
  return [...head, summaryBodyCell(row.date, "CENTER")];
}

/**
 * Full content for the Summary worksheet: dynamic title, header row, and one
 * row per tactic with its earliest go-live date (or "Pending"). The app fully
 * owns this tab, so it is rewritten wholesale on each sync (it is tiny).
 * `mergeTitle` is only needed the first time (avoids re-merging on refresh).
 */
function summaryContentRequests(
  sheetId: number,
  campaignName: string,
  summary: CampaignStatusSummary,
  mergeTitle: boolean,
  writeManualDate: boolean
): sheets_v4.Schema$Request[] {
  const requests: sheets_v4.Schema$Request[] = [
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { hideGridlines: true } },
        fields: "gridProperties.hideGridlines",
      },
    },
    {
      repeatCell: {
        range: { sheetId },
        cell: { userEnteredFormat: { backgroundColor: WHITE } },
        fields: "userEnteredFormat.backgroundColor",
      },
    },
    // Title (single top-left cell; merged across the 3 columns on first write).
    {
      updateCells: {
        rows: [{ values: [summaryTitleCell(campaignStatusSummaryTitle(campaignName))] }],
        fields: "userEnteredValue,userEnteredFormat",
        start: { sheetId, rowIndex: SUMMARY_TITLE_ROW, columnIndex: 0 },
      },
    },
    // Header row.
    {
      updateCells: {
        rows: [{ values: SUMMARY_HEADERS.map((h) => summaryHeaderCell(h)) }],
        fields: "userEnteredValue,userEnteredFormat",
        start: { sheetId, rowIndex: SUMMARY_HEADER_ROW, columnIndex: 0 },
      },
    },
    // Data rows.
    {
      updateCells: {
        rows: summary.rows.map((row) => ({
          values: summaryRowCells(row, writeManualDate),
        })),
        fields: "userEnteredValue,userEnteredFormat,dataValidation",
        start: { sheetId, rowIndex: SUMMARY_DATA_ROW, columnIndex: 0 },
      },
    },
  ];

  if (mergeTitle) {
    requests.push({
      mergeCells: {
        mergeType: "MERGE_ALL",
        range: {
          sheetId,
          startRowIndex: SUMMARY_TITLE_ROW,
          endRowIndex: SUMMARY_TITLE_ROW + 1,
          startColumnIndex: 0,
          endColumnIndex: SUMMARY_HEADERS.length,
        },
      },
    });
  }

  SUMMARY_COL_WIDTHS.forEach((pixelSize, i) => {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId, dimension: "COLUMNS", startIndex: i, endIndex: i + 1 },
        properties: { pixelSize },
        fields: "pixelSize",
      },
    });
  });

  return requests;
}

/** addSheet request that inserts the Summary worksheet as the first tab. */
function addSummarySheetRequest(rowCount: number): sheets_v4.Schema$Request {
  return {
    addSheet: {
      properties: {
        title: SUMMARY_TAB_TITLE,
        index: 0,
        gridProperties: {
          rowCount: Math.max(rowCount, 20),
          columnCount: SUMMARY_HEADERS.length + 1,
        },
      },
    },
  };
}

// --- Sharing ---

async function shareSpreadsheet(
  drive: Awaited<ReturnType<typeof getSheetsWriteClient>>["drive"],
  fileId: string,
  mode: SheetShareMode
): Promise<string | null> {
  try {
    if (mode === "none") return null;
    if (mode === "anyone") {
      await drive.permissions.create({
        fileId,
        requestBody: { type: "anyone", role: "reader" },
      });
      return null;
    }
    if (mode === "domain") {
      const domain = getSheetShareDomain();
      if (!domain) return "Share domain not set (CAMPAIGN_STATUS_SHARE_DOMAIN).";
      await drive.permissions.create({
        fileId,
        requestBody: { type: "domain", role: "reader", domain },
      });
      return null;
    }
    // emails
    const emails = getSheetShareEmails();
    if (emails.length === 0) return "No client emails set (CAMPAIGN_STATUS_SHARE_EMAILS).";
    for (const email of emails) {
      await drive.permissions.create({
        fileId,
        sendNotificationEmail: false,
        requestBody: { type: "user", role: "reader", emailAddress: email },
      });
    }
    return null;
  } catch {
    // Sharing is best-effort — the sheet still exists and is owned by the SA.
    return "Sheet created, but automatic sharing failed. Share it manually in Drive, or check that the Drive API + drive.file scope are enabled.";
  }
}

function spreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

// --- Public engine API ---

export type CreateSheetResult = {
  spreadsheetId: string;
  spreadsheetUrl: string;
  structureSignature: string;
  shareWarning: string | null;
};

/**
 * Create + populate a brand-new spreadsheet for a campaign projection.
 * Service account owns the file; sharing is best-effort.
 */
export async function createCampaignStatusSpreadsheet(
  campaignName: string,
  projection: CampaignStatusSheet
): Promise<CreateSheetResult> {
  const { sheets, drive } = await getSheetsWriteClient();

  const summary = buildCampaignStatusSummary(projection);

  const created = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title: campaignStatusSheetTitle(campaignName) },
      sheets: [
        {
          properties: {
            title: SUMMARY_TAB_TITLE,
            index: 0,
            gridProperties: {
              rowCount: Math.max(summary.rows.length + 6, 20),
              columnCount: SUMMARY_HEADERS.length + 1,
            },
          },
        },
        ...projection.tabs.map((tab) => {
          const grid = buildTabGrid(tab);
          return {
            properties: {
              title: tab.label,
              gridProperties: {
                rowCount: Math.max(grid.rowCount + 2, 20),
                columnCount: Math.max(grid.colCount + 1, 6),
              },
            },
          };
        }),
      ],
    },
  });

  const spreadsheetId = created.data.spreadsheetId;
  if (!spreadsheetId) {
    throw new Error("Google did not return a spreadsheet ID.");
  }

  const sheetIdByTitle = new Map<string, number>();
  for (const s of created.data.sheets ?? []) {
    const title = s.properties?.title;
    const id = s.properties?.sheetId;
    if (title != null && id != null) sheetIdByTitle.set(title, id);
  }

  const requests: sheets_v4.Schema$Request[] = [];
  const summaryId = sheetIdByTitle.get(SUMMARY_TAB_TITLE);
  if (summaryId != null) {
    // Brand-new sheet → seed the Evergreen default date.
    requests.push(...summaryContentRequests(summaryId, campaignName, summary, true, true));
  }
  for (const tab of projection.tabs) {
    const sheetId = sheetIdByTitle.get(tab.label);
    if (sheetId == null) continue;
    requests.push(...tabContentRequests(sheetId, tab, true));
  }
  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });
  }

  const shareWarning = await shareSpreadsheet(drive, spreadsheetId, getSheetShareMode());

  return {
    spreadsheetId,
    spreadsheetUrl: spreadsheetUrl(spreadsheetId),
    structureSignature: computeStructureSignature(projection),
    shareWarning,
  };
}

/**
 * Data-only sync: push current status/dates + colors to existing cells.
 * Batched — one metadata read + one batchUpdate regardless of item count.
 * Never rewrites titles/headers/structure.
 */
export async function pushCampaignStatusData(
  spreadsheetId: string,
  projection: CampaignStatusSheet
): Promise<void> {
  const { sheets } = await getSheetsWriteClient();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  });
  const sheetIdByTitle = new Map<string, number>();
  for (const s of meta.data.sheets ?? []) {
    const title = s.properties?.title;
    const id = s.properties?.sheetId;
    if (title != null && id != null) sheetIdByTitle.set(title, id);
  }

  // Summary tab: create it as the first worksheet if the sheet predates this
  // feature, then refresh its dates in the same batch as the data push.
  const summary = buildCampaignStatusSummary(projection);
  let summaryId = sheetIdByTitle.get(SUMMARY_TAB_TITLE);
  let summaryJustCreated = false;
  if (summaryId == null) {
    const added = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [addSummarySheetRequest(summary.rows.length + 6)],
      },
    });
    summaryId = added.data.replies?.[0]?.addSheet?.properties?.sheetId ?? undefined;
    summaryJustCreated = true;
  }

  // Seed the Evergreen default only when the Summary/manual cell is empty;
  // otherwise preserve the client's manual date.
  const writeManualDate =
    summaryJustCreated ||
    !(await evergreenDateAlreadyPresent(sheets, spreadsheetId, summary));

  const requests: sheets_v4.Schema$Request[] = [];
  if (summaryId != null) {
    requests.push(
      ...summaryContentRequests(
        summaryId,
        projection.campaignName,
        summary,
        summaryJustCreated,
        writeManualDate
      )
    );
  }
  for (const tab of projection.tabs) {
    const sheetId = sheetIdByTitle.get(tab.label);
    if (sheetId == null) continue; // tab missing → handled by structure sync
    // Re-assert the plain-paper look on every data sync too.
    requests.push({
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { hideGridlines: true } },
        fields: "gridProperties.hideGridlines",
      },
    });
    const grid = buildTabGrid(tab);
    for (const placed of grid.blocks) {
      requests.push(blockDataRequest(sheetId, placed));
    }
  }

  if (requests.length === 0) return;
  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });
}

/**
 * Structure sync: additive + non-destructive. Adds any missing worksheets and
 * rewrites the app-owned grid (legend/titles/headers/data) for current tabs.
 * Extra worksheets or client cells outside the grid are left untouched.
 */
export async function applyStructureSync(
  spreadsheetId: string,
  projection: CampaignStatusSheet
): Promise<{ structureSignature: string }> {
  const { sheets } = await getSheetsWriteClient();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  });
  const existing = new Map<string, number>();
  for (const s of meta.data.sheets ?? []) {
    const title = s.properties?.title;
    const id = s.properties?.sheetId;
    if (title != null && id != null) existing.set(title, id);
  }

  const summary = buildCampaignStatusSummary(projection);

  // 1. Add missing worksheets (Summary first, then any missing tactic tabs).
  const addRequests: sheets_v4.Schema$Request[] = [];
  const newTitles = new Set<string>();
  if (!existing.has(SUMMARY_TAB_TITLE)) {
    addRequests.push(addSummarySheetRequest(summary.rows.length + 6));
    newTitles.add(SUMMARY_TAB_TITLE);
  }
  for (const tab of projection.tabs) {
    if (!existing.has(tab.label)) {
      const grid = buildTabGrid(tab);
      addRequests.push({
        addSheet: {
          properties: {
            title: tab.label,
            gridProperties: {
              rowCount: Math.max(grid.rowCount + 2, 20),
              columnCount: Math.max(grid.colCount + 1, 6),
            },
          },
        },
      });
      newTitles.add(tab.label);
    }
  }
  if (addRequests.length > 0) {
    const added = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: addRequests },
    });
    for (const reply of added.data.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title != null && props.sheetId != null) {
        existing.set(props.title, props.sheetId);
      }
    }
  }

  // 2. Rewrite content for all current tabs. Merge titles only on new tabs to
  //    avoid re-merging already-merged ranges on existing tabs.
  const requests: sheets_v4.Schema$Request[] = [];
  const summaryId = existing.get(SUMMARY_TAB_TITLE);
  if (summaryId != null) {
    const summaryIsNew = newTitles.has(SUMMARY_TAB_TITLE);
    const writeManualDate =
      summaryIsNew ||
      !(await evergreenDateAlreadyPresent(sheets, spreadsheetId, summary));
    requests.push(
      ...summaryContentRequests(
        summaryId,
        projection.campaignName,
        summary,
        summaryIsNew,
        writeManualDate
      )
    );
  }
  for (const tab of projection.tabs) {
    const sheetId = existing.get(tab.label);
    if (sheetId == null) continue;
    requests.push(...tabContentRequests(sheetId, tab, newTitles.has(tab.label)));
  }
  if (requests.length > 0) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });
  }

  return { structureSignature: computeStructureSignature(projection) };
}

/**
 * Read the actual structure of the spreadsheet (per worksheet: block titles,
 * nameplate columns, language rows) for the mismatch diff. Read-only.
 */
export async function readSheetStructureShape(
  spreadsheetId: string
): Promise<StructureShape> {
  const { sheets } = await getSheetsWriteClient();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(title)",
  });
  const titles = (meta.data.sheets ?? [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  if (titles.length === 0) return { entries: [] };

  const ranges = titles.map((t) => `'${t.replace(/'/g, "''")}'!A1:${columnLetter(60)}200`);
  const batch = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
  });

  const entries: StructureEntry[] = [];
  const valueRanges = batch.data.valueRanges ?? [];
  valueRanges.forEach((vr, i) => {
    const tabLabel = titles[i]!;
    const rows = (vr.values ?? []) as string[][];
    entries.push(...parseWorksheetShape(tabLabel, rows));
  });

  return { entries };
}

/** Parse one worksheet's value grid into structure entries. */
function parseWorksheetShape(
  tabLabel: string,
  rows: string[][]
): StructureEntry[] {
  const entries: StructureEntry[] = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? [];
    if ((row[0] ?? "").trim() !== HEADER_MARKER) continue;

    const nameplates = row
      .slice(1)
      .map((c) => (c ?? "").trim())
      .filter(Boolean);
    const blockTitle = (rows[r - 1]?.[0] ?? "").trim();
    if (!blockTitle || nameplates.length === 0) continue;

    for (let d = r + 1; d < rows.length; d++) {
      const dataRow = rows[d] ?? [];
      const language = (dataRow[0] ?? "").trim();
      if (!language) break; // end of this block's data
      if (language === HEADER_MARKER) break;
      for (const nameplate of nameplates) {
        entries.push({
          tacticLabel: tabLabel,
          blockTitle,
          nameplate,
          language,
          key: [tabLabel, blockTitle, nameplate, language].join("\u0000"),
        });
      }
    }
  }
  return entries;
}

// --- Data verification (sheet vs WorkTracker) ---

export type CampaignStatusDataMismatch = {
  tacticLabel: string;
  blockTitle: string;
  language: string;
  nameplate: string;
  /** What WorkTracker says the cell should show. */
  expected: string;
  /** What the Google Sheet currently shows. */
  actual: string;
};

export type CampaignStatusDataVerification = {
  matches: boolean;
  checkedCells: number;
  mismatches: CampaignStatusDataMismatch[];
  /** Tabs expected by WorkTracker but not present in the sheet. */
  missingTabs: string[];
};

/**
 * Compare every status cell's FORMATTED value in the sheet against the current
 * WorkTracker projection. Read-only — one metadata read + one batched values
 * read. Dates are compared as displayed ("mmm-dd"), so a client-edited date
 * shows up as a mismatch.
 */
export async function verifyCampaignStatusData(
  spreadsheetId: string,
  projection: CampaignStatusSheet
): Promise<CampaignStatusDataVerification> {
  const { sheets } = await getSheetsWriteClient();

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(title)",
  });
  const titles = new Set(
    (meta.data.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const targets: { tabLabel: string; placed: PlacedBlock; range: string }[] = [];
  const missingTabs: string[] = [];
  for (const tab of projection.tabs) {
    if (!titles.has(tab.label)) {
      missingTabs.push(tab.label);
      continue;
    }
    const grid = buildTabGrid(tab);
    for (const placed of grid.blocks) {
      const rowCount = placed.block.languageRows.length;
      const colCount = placed.block.nameplateColumns.length;
      if (rowCount === 0 || colCount === 0) continue;
      const topLeft = { row: placed.dataStartRow, col: placed.dataStartCol };
      const bottomRight = {
        row: placed.dataStartRow + rowCount - 1,
        col: placed.dataStartCol + colCount - 1,
      };
      const a1 = `${cellA1(topLeft)}:${cellA1(bottomRight)}`;
      targets.push({
        tabLabel: tab.label,
        placed,
        range: rangeWithSheet(tab.label, a1),
      });
    }
  }

  const mismatches: CampaignStatusDataMismatch[] = [];
  let checkedCells = 0;

  if (targets.length > 0) {
    const res = await sheets.spreadsheets.values.batchGet({
      spreadsheetId,
      ranges: targets.map((t) => t.range),
      valueRenderOption: "FORMATTED_VALUE",
      dateTimeRenderOption: "FORMATTED_STRING",
    });
    const valueRanges = res.data.valueRanges ?? [];

    targets.forEach((target, i) => {
      const rows = (valueRanges[i]?.values ?? []) as string[][];
      const block = target.placed.block;
      block.languageRows.forEach((lang, li) => {
        block.nameplateColumns.forEach((np, ni) => {
          const cellData = block.cells[lang]?.[np];
          const isLive = cellData?.status === "live" && !!cellData?.goLiveDate;
          const actual = (rows[li]?.[ni] ?? "").trim();
          checkedCells += 1;
          // Pending cells are intentionally blank + client-editable (calendar
          // picker), so any value there is allowed. Only assert live go-live
          // dates against WorkTracker.
          if (isLive) {
            const expected = (cellData?.display ?? "").trim();
            if (expected !== actual) {
              mismatches.push({
                tacticLabel: target.tabLabel,
                blockTitle: block.title,
                language: lang,
                nameplate: np,
                expected,
                actual: actual || "(empty)",
              });
            }
          }
        });
      });
    });
  }

  return {
    matches: mismatches.length === 0 && missingTabs.length === 0,
    checkedCells,
    mismatches,
    missingTabs,
  };
}
