import {
  ALL_REPORTING_REGION_TOKENS,
  ITTT_JULY_VIEW_SLUG,
} from "@/lib/pacing/constants";

/**
 * ITTT July — campaign name patterns per worksheet.
 * Flight tokens (JanDec, Jul, etc.) describe timing, not campaign type.
 * The pacing view determines campaign type; worksheets determine tactic scope.
 */
export const ITTT_JULY_WORKSHEET_PATTERNS: Record<string, string> = {
  Display: "JanDec_Base_Display",
  "Demand Gen": "Jul_Base_DemandGen",
  Social: "Jul_Base_Social",
  YouTube: "Jul_Base_YouTube",
};

export type ClassifiedImportRow = {
  regionCode: string;
  campaignType: string;
  isLive: boolean;
};

/** Detect reporting region token from campaign name (longest match first). */
export function parseRegionCode(campaignName: string): string | null {
  const upper = campaignName.toUpperCase();
  for (const token of ALL_REPORTING_REGION_TOKENS) {
    if (upper.includes(token)) return token;
  }
  return null;
}

function matchesWorksheetPattern(sheetName: string, campaignName: string): boolean {
  const pattern = ITTT_JULY_WORKSHEET_PATTERNS[sheetName];
  if (!pattern) return false;
  return campaignName.includes(pattern);
}

/**
 * Classify a sheet row for import into a pacing view.
 * Returns null when the row does not belong to this view/worksheet.
 */
export function classifyRowForPacingView(
  viewSlug: string,
  sheetName: string,
  campaignName: string,
  flightStart: string | null,
  tacticName: string,
  viewCampaignType: string
): ClassifiedImportRow | null {
  if (viewSlug === ITTT_JULY_VIEW_SLUG) {
    if (!matchesWorksheetPattern(sheetName, campaignName)) {
      return null;
    }
  } else {
    return null;
  }

  const regionCode = parseRegionCode(campaignName);
  if (!regionCode) return null;

  // YouTube campaigns may exist before launch — empty Went Live On = not live.
  const isLive = tacticName !== "YouTube" || Boolean(flightStart);

  return {
    regionCode,
    campaignType: viewCampaignType,
    isLive,
  };
}
