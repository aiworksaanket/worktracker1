import ExcelJS from "exceljs";

import {
  CAMPAIGN_STATUS_COLUMN_HEADER_FILL,
  CAMPAIGN_STATUS_EXCEL_FILL,
  CAMPAIGN_STATUS_HEADER_FILL,
  CAMPAIGN_STATUS_LEGEND,
} from "@/lib/campaign-status/colors";
import { groupStatusBlocksIntoLayoutRows } from "@/lib/campaign-status/layout-rows";
import type {
  CampaignStatusBlock,
  CampaignStatusSheet,
} from "@/lib/campaign-status/types";

/** Blank columns between side-by-side blocks (matches page gap). */
const BLOCK_GAP_COLS = 1;
/** Blank rows between horizontal layout bands (CEN / PAC / PRA+ATL). */
const LAYOUT_ROW_GAP = 2;

function safeSheetName(label: string, used: Set<string>): string {
  let base = label.replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31);
  if (!base) base = "Sheet";
  let name = base;
  let i = 2;
  while (used.has(name)) {
    const suffix = ` (${i})`;
    name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    i += 1;
  }
  used.add(name);
  return name;
}

/**
 * Build a client-ready .xlsx workbook from a Campaign Status sheet model.
 * Layout matches the platform: legend on top, then CEN / PAC / PRA+ATL
 * blocks side-by-side in the same horizontal bands as the UI.
 */
export async function buildCampaignStatusWorkbook(
  sheet: CampaignStatusSheet
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "WorkTracker360";
  workbook.created = new Date();

  const usedNames = new Set<string>();

  for (const tab of sheet.tabs) {
    const ws = workbook.addWorksheet(safeSheetName(tab.label, usedNames), {
      views: [{ showGridLines: false }],
    });

    let row = writeLegend(ws, 1);
    row += 1; // spacer under legend

    const layoutRows = groupStatusBlocksIntoLayoutRows(tab.blocks);
    let maxCol = 2;
    const languageCols = new Set<number>();

    for (const layoutRow of layoutRows) {
      let col = 1;
      let bandHeight = 0;

      for (const block of layoutRow.blocks) {
        const placed = writeBlock(ws, block, row, col);
        if (placed.width === 0) continue;
        languageCols.add(col);
        bandHeight = Math.max(bandHeight, placed.height);
        col += placed.width + BLOCK_GAP_COLS;
        maxCol = Math.max(maxCol, col - BLOCK_GAP_COLS);
      }

      if (bandHeight > 0) {
        row += bandHeight + LAYOUT_ROW_GAP;
      }
    }

    for (let c = 1; c <= maxCol; c++) {
      ws.getColumn(c).width = languageCols.has(c) ? 22 : 14;
    }
  }

  if (workbook.worksheets.length === 0) {
    const ws = workbook.addWorksheet("Campaign Status");
    ws.getCell(1, 1).value = "No structures generated for this campaign.";
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

/** Legend row matching the platform (above the grids). */
function writeLegend(ws: ExcelJS.Worksheet, startRow: number): number {
  const title = ws.getCell(startRow, 1);
  title.value = "Legend";
  title.font = { bold: true, size: 11 };
  ws.getRow(startRow).height = 18;

  const legendRow = startRow + 1;
  let col = 1;
  for (const item of CAMPAIGN_STATUS_LEGEND) {
    const swatch = ws.getCell(legendRow, col);
    swatch.value = item.label;
    swatch.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: CAMPAIGN_STATUS_EXCEL_FILL[item.band] },
    };
    swatch.border = thinBorder();
    swatch.alignment = { horizontal: "center", vertical: "middle" };
    swatch.font = { bold: true, size: 10 };

    const desc = ws.getCell(legendRow, col + 1);
    desc.value = item.description;
    desc.font = { size: 10, color: { argb: "FF555555" } };
    desc.alignment = { vertical: "middle", horizontal: "left" };

    col += 3; // swatch + description + gap
  }
  ws.getRow(legendRow).height = 20;

  return legendRow; // last used row
}

/**
 * Write one Language × Nameplate block at (startRow, startCol).
 * Returns rows/cols occupied (not including inter-block gap).
 */
function writeBlock(
  ws: ExcelJS.Worksheet,
  block: CampaignStatusBlock,
  startRow: number,
  startCol: number
): { height: number; width: number } {
  const colCount = 1 + block.nameplateColumns.length;
  if (colCount < 2 || block.languageRows.length === 0) {
    return { height: 0, width: 0 };
  }

  const endCol = startCol + colCount - 1;
  let row = startRow;

  // Title (primary red)
  ws.mergeCells(row, startCol, row, endCol);
  const titleCell = ws.getCell(row, startCol);
  titleCell.value = block.title;
  titleCell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
  titleCell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: CAMPAIGN_STATUS_HEADER_FILL },
  };
  titleCell.alignment = { vertical: "middle", horizontal: "left" };
  ws.getRow(row).height = 22;
  for (let c = startCol; c <= endCol; c++) {
    ws.getCell(row, c).border = thinBorder();
    ws.getCell(row, c).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: CAMPAIGN_STATUS_HEADER_FILL },
    };
  }
  row += 1;

  // Column headers
  const headerRow = ws.getRow(row);
  const langHeader = headerRow.getCell(startCol);
  langHeader.value = "Language / Nameplate";
  block.nameplateColumns.forEach((np, i) => {
    headerRow.getCell(startCol + 1 + i).value = np;
  });
  for (let c = startCol; c <= endCol; c++) {
    const cell = headerRow.getCell(c);
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: CAMPAIGN_STATUS_COLUMN_HEADER_FILL },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = thinBorder();
  }
  headerRow.height = 20;
  row += 1;

  // Language × nameplate cells
  for (const lang of block.languageRows) {
    const dataRow = ws.getRow(row);
    const langCell = dataRow.getCell(startCol);
    langCell.value = lang;
    langCell.font = { bold: true, size: 10 };
    langCell.alignment = { vertical: "middle", horizontal: "center" };
    langCell.border = thinBorder();

    block.nameplateColumns.forEach((np, i) => {
      const statusCell = block.cells[lang]?.[np];
      const excelCell = dataRow.getCell(startCol + 1 + i);
      excelCell.value = statusCell?.display ?? "Pending";
      excelCell.alignment = { vertical: "middle", horizontal: "center" };
      excelCell.border = thinBorder();
      excelCell.font = { size: 10 };
      const band = statusCell?.colorBand ?? "pending";
      excelCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: CAMPAIGN_STATUS_EXCEL_FILL[band] },
      };
    });
    row += 1;
  }

  return {
    height: 2 + block.languageRows.length,
    width: colCount,
  };
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const edge: Partial<ExcelJS.Border> = {
    style: "thin",
    color: { argb: "FF000000" },
  };
  return { top: edge, left: edge, bottom: edge, right: edge };
}
