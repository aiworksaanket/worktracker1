import { ALL_REPORTING_REGION_TOKENS } from "@/lib/pacing/constants";
import {
  detectCampaignTypeLabelFromName,
} from "@/lib/pacing/campaign-type";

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

/**
 * Classify a sheet row for import into a pacing view.
 *
 * Campaign type is detected once here from the campaign name (see
 * lib/pacing/campaign-type.ts) and compared against the target view's
 * registered `campaign_type`. Worksheet name only determines tactic scope —
 * it plays no role in campaign-type detection, since a single tactic
 * worksheet (e.g. "Display") contains rows for all three campaign types.
 *
 * Returns null when the row's detected campaign type does not match the
 * target view, or when no region token can be parsed from the name.
 */
export function classifyRowForPacingView(
  viewCampaignType: string,
  campaignName: string,
  flightStart: string | null,
  tacticName: string
): ClassifiedImportRow | null {
  const detectedLabel = detectCampaignTypeLabelFromName(campaignName);
  if (!detectedLabel || detectedLabel !== viewCampaignType) {
    return null;
  }

  const regionCode = parseRegionCode(campaignName);
  if (!regionCode) return null;

  // YouTube campaigns may exist before launch — empty Went Live On = not live.
  const isLive = tacticName !== "YouTube" || Boolean(flightStart);

  return {
    regionCode,
    campaignType: detectedLabel,
    isLive,
  };
}
