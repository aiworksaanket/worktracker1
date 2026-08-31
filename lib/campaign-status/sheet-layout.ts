import { createHash } from "crypto";

import { CAMPAIGN_STATUS_LEGEND } from "@/lib/campaign-status/colors";
import { groupStatusBlocksIntoLayoutRows } from "@/lib/campaign-status/layout-rows";
import type {
  CampaignStatusBlock,
  CampaignStatusSheet,
  CampaignStatusTab,
} from "@/lib/campaign-status/types";

/**
 * Deterministic geometry for the Campaign Status Google Sheet.
 *
 * The service account both generates and owns the sheet, so every cell address
 * is a pure function of the Campaign Builder projection (block order, sorted
 * language rows, nameplate columns). This is the SAME layout the Excel export
 * produces (see lib/campaign-status/export-xlsx.ts), so the live sheet, the
 * Excel file, and the on-page grids all line up.
 *
 * Constants below intentionally mirror export-xlsx.ts. They must stay in sync
 * with that file; changing one without the other only affects visual spacing,
 * never correctness of the itemId -> cell mapping.
 */

// --- Layout constants (mirror export-xlsx.ts) ---
const BLOCK_GAP_COLS = 1;
const LAYOUT_ROW_GAP = 2;
const LEGEND_TO_TABLES_GAP = 3;
/** Legend occupies: 1 header row + one row per legend band. */
const LEGEND_ROWS = 1 + CAMPAIGN_STATUS_LEGEND.length;

/** All coordinates are 1-indexed (row, col), matching the Excel writer. */
export type CellRef = { row: number; col: number };

export type PlacedBlock = {
  block: CampaignStatusBlock;
  /** Title row (merged across the block width). */
  titleRow: number;
  /** Header row (Language / Nameplate + nameplate columns). */
  headerRow: number;
  /** Left column of the block (the Language column). */
  startCol: number;
  /** 1 + nameplateColumns.length. */
  colCount: number;
  /** Top-left of the data grid (first language row, Language column). */
  dataStartRow: number;
  /** First nameplate data column (startCol + 1). */
  dataStartCol: number;
};

export type TabGrid = {
  tab: CampaignStatusTab;
  /** Last row used by the legend block (1-indexed). */
  legendLastRow: number;
  blocks: PlacedBlock[];
  /** Extents for sizing the worksheet. */
  rowCount: number;
  colCount: number;
};

/** Convert a 1-indexed column number to spreadsheet letters (1 -> A, 27 -> AA). */
export function columnLetter(col: number): string {
  let n = col;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

/** 1-indexed (row, col) -> "A1" (no sheet prefix). */
export function cellA1(ref: CellRef): string {
  return `${columnLetter(ref.col)}${ref.row}`;
}

/** Wrap a bare A1 range with a quoted worksheet title: 'Tab Name'!A1:C4. */
export function rangeWithSheet(title: string, a1: string): string {
  return `'${title.replace(/'/g, "''")}'!${a1}`;
}

/**
 * Place all blocks of one tactic tab into horizontal bands (CEN / PAC /
 * PRA+ATL), exactly like the Excel export and on-page layout.
 */
export function buildTabGrid(tab: CampaignStatusTab): TabGrid {
  const layoutRows = groupStatusBlocksIntoLayoutRows(tab.blocks);

  const legendLastRow = LEGEND_ROWS; // legend starts at row 1
  let row = legendLastRow + LEGEND_TO_TABLES_GAP; // first band top row

  const placed: PlacedBlock[] = [];
  let maxCol = 2;

  for (const layoutRow of layoutRows) {
    let col = 1;
    let bandHeight = 0;

    for (const block of layoutRow.blocks) {
      const colCount = 1 + block.nameplateColumns.length;
      if (colCount < 2 || block.languageRows.length === 0) continue;

      placed.push({
        block,
        titleRow: row,
        headerRow: row + 1,
        startCol: col,
        colCount,
        dataStartRow: row + 2,
        dataStartCol: col + 1,
      });

      const height = 2 + block.languageRows.length;
      bandHeight = Math.max(bandHeight, height);
      col += colCount + BLOCK_GAP_COLS;
      maxCol = Math.max(maxCol, col - BLOCK_GAP_COLS);
    }

    if (bandHeight > 0) {
      row += bandHeight + LAYOUT_ROW_GAP;
    }
  }

  return {
    tab,
    legendLastRow,
    blocks: placed,
    rowCount: Math.max(row, LEGEND_ROWS + 1),
    colCount: Math.max(maxCol, 2),
  };
}

/** Cell reference for one (language, nameplate) inside a placed block. */
export function dataCellRef(
  placed: PlacedBlock,
  languageIndex: number,
  nameplateIndex: number
): CellRef {
  return {
    row: placed.dataStartRow + languageIndex,
    col: placed.dataStartCol + nameplateIndex,
  };
}

/**
 * Stable structure signature for a projection. Any change to the set/order of
 * tabs, blocks, nameplate columns, or language rows changes the hash — which
 * is what triggers the mismatch review flow before structural writes.
 *
 * Status/date VALUES are intentionally excluded — they are data, not structure.
 */
export function computeStructureSignature(sheet: CampaignStatusSheet): string {
  const shape = sheet.tabs.map((tab) => ({
    tacticId: tab.tacticId,
    label: tab.label,
    blocks: tab.blocks.map((b) => ({
      id: b.id,
      title: b.title,
      parent: b.regionParent,
      leaves: b.regionLeaves,
      variant: b.variant,
      nameplates: b.nameplateColumns,
      languages: b.languageRows,
    })),
  }));
  return createHash("sha256")
    .update(JSON.stringify(shape))
    .digest("hex");
}
