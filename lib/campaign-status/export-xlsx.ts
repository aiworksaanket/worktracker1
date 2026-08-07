import ExcelJS from "exceljs";

import {
  CAMPAIGN_STATUS_COLUMN_HEADER_FILL,
  CAMPAIGN_STATUS_EXCEL_FILL,
  CAMPAIGN_STATUS_HEADER_FILL,
  CAMPAIGN_STATUS_LEGEND,
} from "@/lib/campaign-status/colors";
import type { CampaignStatusSheet } from "@/lib/campaign-status/types";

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

    let row = 1;

    for (const block of tab.blocks) {
      const colCount = 1 + block.nameplateColumns.length;
      if (colCount < 2) continue;

      // Purple title row
      ws.mergeCells(row, 1, row, colCount);
      const titleCell = ws.getCell(row, 1);
      titleCell.value = block.title;
      titleCell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
      titleCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: CAMPAIGN_STATUS_HEADER_FILL },
      };
      titleCell.alignment = { vertical: "middle", horizontal: "left" };
      ws.getRow(row).height = 22;
      for (let c = 1; c <= colCount; c++) {
        ws.getCell(row, c).border = thinBorder();
      }
      row += 1;

      // Black column headers
      const headerRow = ws.getRow(row);
      headerRow.getCell(1).value = "Language / Nameplate";
      block.nameplateColumns.forEach((np, i) => {
        headerRow.getCell(i + 2).value = np;
      });
      for (let c = 1; c <= colCount; c++) {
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

      // Data rows
      for (const lang of block.languageRows) {
        const dataRow = ws.getRow(row);
        dataRow.getCell(1).value = lang;
        dataRow.getCell(1).font = { bold: true, size: 10 };
        dataRow.getCell(1).alignment = {
          vertical: "middle",
          horizontal: "center",
        };
        dataRow.getCell(1).border = thinBorder();

        block.nameplateColumns.forEach((np, i) => {
          const statusCell = block.cells[lang]?.[np];
          const excelCell = dataRow.getCell(i + 2);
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

      // Spacer between blocks
      row += 1;
    }

    // Legend
    row += 1;
    const legendTitle = ws.getCell(row, 1);
    legendTitle.value = "Legend";
    legendTitle.font = { bold: true, size: 11 };
    row += 1;

    for (const item of CAMPAIGN_STATUS_LEGEND) {
      const swatch = ws.getCell(row, 1);
      swatch.value = item.label;
      swatch.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: CAMPAIGN_STATUS_EXCEL_FILL[item.band] },
      };
      swatch.border = thinBorder();
      swatch.alignment = { horizontal: "center" };
      ws.getCell(row, 2).value = item.description;
      row += 1;
    }

    ws.getColumn(1).width = 22;
    for (let c = 2; c <= 12; c++) {
      ws.getColumn(c).width = 14;
    }
  }

  if (workbook.worksheets.length === 0) {
    const ws = workbook.addWorksheet("Campaign Status");
    ws.getCell(1, 1).value = "No structures generated for this campaign.";
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const edge: Partial<ExcelJS.Border> = {
    style: "thin",
    color: { argb: "FF000000" },
  };
  return { top: edge, left: edge, bottom: edge, right: edge };
}
