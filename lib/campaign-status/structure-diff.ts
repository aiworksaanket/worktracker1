import type { CampaignStatusSheet } from "@/lib/campaign-status/types";

/**
 * Structure comparison between the Campaign Builder projection and the current
 * Google Sheet. Pure functions only — the Google read happens in the sync
 * engine and is passed in as a StructureShape.
 *
 * The goal is a reviewable, non-destructive diff: the system never silently
 * deletes or overwrites unexpected sheet structure. It reports what is missing
 * from the sheet and what is unexpected in the sheet, and lets an admin
 * explicitly confirm a structural sync.
 */

export type StructureEntry = {
  /** Worksheet / tactic tab label, e.g. "Offer Display Banners". */
  tacticLabel: string;
  /** Block title, e.g. "CEN (OTDA) - Display". */
  blockTitle: string;
  nameplate: string;
  language: string;
  /** Stable join key across both sides of the diff. */
  key: string;
};

export type StructureShape = {
  entries: StructureEntry[];
};

export type StructureDiff = {
  matches: boolean;
  /** In Campaign Builder but absent from the sheet. */
  missingFromSheet: StructureEntry[];
  /** In the sheet but no longer in Campaign Builder. */
  unexpectedInSheet: StructureEntry[];
};

function entryKey(
  tacticLabel: string,
  blockTitle: string,
  nameplate: string,
  language: string
): string {
  return [tacticLabel, blockTitle, nameplate, language].join("\u0000");
}

/** Flatten a Campaign Status projection into comparable structure entries. */
export function shapeFromProjection(
  sheet: CampaignStatusSheet
): StructureShape {
  const entries: StructureEntry[] = [];
  for (const tab of sheet.tabs) {
    for (const block of tab.blocks) {
      for (const nameplate of block.nameplateColumns) {
        for (const language of block.languageRows) {
          entries.push({
            tacticLabel: tab.label,
            blockTitle: block.title,
            nameplate,
            language,
            key: entryKey(tab.label, block.title, nameplate, language),
          });
        }
      }
    }
  }
  return { entries };
}

/**
 * Compute the difference between the Builder-derived shape and the sheet shape.
 * `missingFromSheet` = Builder has it, sheet lacks it.
 * `unexpectedInSheet` = sheet has it, Builder lacks it.
 */
export function diffStructures(
  builder: StructureShape,
  sheet: StructureShape
): StructureDiff {
  const builderKeys = new Map(builder.entries.map((e) => [e.key, e]));
  const sheetKeys = new Map(sheet.entries.map((e) => [e.key, e]));

  const missingFromSheet: StructureEntry[] = [];
  for (const [key, entry] of builderKeys) {
    if (!sheetKeys.has(key)) missingFromSheet.push(entry);
  }

  const unexpectedInSheet: StructureEntry[] = [];
  for (const [key, entry] of sheetKeys) {
    if (!builderKeys.has(key)) unexpectedInSheet.push(entry);
  }

  return {
    matches: missingFromSheet.length === 0 && unexpectedInSheet.length === 0,
    missingFromSheet,
    unexpectedInSheet,
  };
}

/** Compact "Tactic > Block > Nameplate > Language" label for UI/logging. */
export function formatStructureEntry(entry: StructureEntry): string {
  return `${entry.blockTitle} > ${entry.nameplate} > ${entry.language}`;
}
