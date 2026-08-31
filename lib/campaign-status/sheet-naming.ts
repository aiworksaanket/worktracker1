/**
 * Dynamic Google Sheet naming for Campaign Status sync.
 *
 * The client-facing spreadsheet title is derived entirely from the campaign
 * name — nothing is hardcoded (no "GIAG", "Sep", "2026", etc.).
 *
 * Example: campaign "GIAG Sep 2026" ->
 *   "[TDA] Toyota - GIAG Sep 2026 | Media - Ads Trafficking Status"
 */

const TITLE_PREFIX = "[TDA] Toyota - ";
const TITLE_SUFFIX = " | Media - Ads Trafficking Status";
const SUMMARY_TITLE_PREFIX = "Summary - Media Ads Trafficking | ";

export function campaignStatusSheetTitle(campaignName: string): string {
  return `${TITLE_PREFIX}${campaignName.trim()}${TITLE_SUFFIX}`;
}

/**
 * Summary tab in-sheet title, e.g.
 *   "Summary - Media Ads Trafficking | [TDA] Toyota - ITTT Aug 2026"
 * Reuses the same "[TDA] Toyota - {name}" fragment as the sheet title.
 */
export function campaignStatusSummaryTitle(campaignName: string): string {
  return `${SUMMARY_TITLE_PREFIX}${TITLE_PREFIX}${campaignName.trim()}`;
}

/**
 * Extract a spreadsheet ID from a full Google Sheets URL or a raw ID.
 * Accepts:
 *   https://docs.google.com/spreadsheets/d/<ID>/edit#gid=0
 *   <ID>            (raw, e.g. 44 chars of [A-Za-z0-9-_])
 * Returns null when nothing usable is found.
 */
export function parseSpreadsheetId(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  const fromUrl = value.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl?.[1]) return fromUrl[1];

  // Raw ID (Google IDs are long, alphanumeric with - and _).
  if (/^[a-zA-Z0-9-_]{20,}$/.test(value)) return value;

  return null;
}
