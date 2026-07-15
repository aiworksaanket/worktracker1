import { ALL_REPORTING_REGION_TOKENS, ITTT_TACTIC_WORKSHEET_PATTERNS } from "@/lib/pacing/constants";
import { detectCampaignTypeLabelFromName } from "@/lib/pacing/campaign-type";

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

function matchesItttWorksheetPattern(
  tacticName: string,
  campaignName: string
): boolean {
  const patterns = ITTT_TACTIC_WORKSHEET_PATTERNS[tacticName];
  if (!patterns) return false;
  const lower = campaignName.toLowerCase();
  return patterns.some((pattern) => lower.includes(pattern));
}

/**
 * Resolve the campaign type label for a sheet row when importing into a view.
 * Newcomer and P&S are detected from name tokens only. ITTT Display rows
 * usually contain JanDec; other ITTT tactics use Jul_Base_* worksheet patterns.
 */
function resolveCampaignTypeForView(
  viewCampaignType: string,
  campaignName: string,
  tacticName: string
): string | null {
  const detectedLabel = detectCampaignTypeLabelFromName(campaignName);
  if (detectedLabel) return detectedLabel;

  if (
    viewCampaignType === "ITTT" &&
    matchesItttWorksheetPattern(tacticName, campaignName)
  ) {
    return "ITTT";
  }

  return null;
}

/**
 * Classify a sheet row for import into a pacing view.
 *
 * Each tactic worksheet (Display, Demand Gen, Social, YouTube) contains rows
 * for all campaign types. Campaign type is detected from the campaign name and
 * must match the target view's `campaign_type`. ITTT non-Display tactics also
 * match worksheet-specific Jul_Base_* patterns when JanDec is absent.
 *
 * Returns null when the row does not belong in the target view, fails the
 * worksheet pattern (ITTT), or has no parseable reporting region.
 */
export function classifyRowForPacingView(
  viewCampaignType: string,
  campaignName: string,
  flightStart: string | null,
  tacticName: string
): ClassifiedImportRow | null {
  const campaignType = resolveCampaignTypeForView(
    viewCampaignType,
    campaignName,
    tacticName
  );
  if (!campaignType || campaignType !== viewCampaignType) {
    return null;
  }

  if (campaignType === "ITTT" && !matchesItttWorksheetPattern(tacticName, campaignName)) {
    return null;
  }

  const regionCode = parseRegionCode(campaignName);
  if (!regionCode) return null;

  // YouTube campaigns may exist before launch — empty Went Live On = not live.
  const isLive = tacticName !== "YouTube" || Boolean(flightStart);

  return {
    regionCode,
    campaignType,
    isLive,
  };
}
