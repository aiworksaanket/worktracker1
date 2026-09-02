/** Shared Evergreen region rows (PAC, PRA, CEN). */
const EVERGREEN_REGION_LABELS_BASE = [
  "PAC (VTDA & BCITDA)",
  "PRA (AB, MB & SK)",
  "CEN (OTDA)",
  "CEN (SWOTDA)",
  "CEN (NOTDA)",
] as const;

/** ITTT and other full-structure campaign types include ATL. */
export const EVERGREEN_REGION_LABELS_ITTT = [
  ...EVERGREEN_REGION_LABELS_BASE,
  "ATL",
] as const;

/** Newcomer campaigns do not include ATL in Evergreen. */
export const EVERGREEN_REGION_LABELS_NEWCOMER = [
  ...EVERGREEN_REGION_LABELS_BASE,
] as const;

/** @deprecated Use evergreenRegionLabelsForCampaignType */
export const EVERGREEN_REGION_LABELS = EVERGREEN_REGION_LABELS_ITTT;

export const EVERGREEN_TITLE_PREFIX = "[TDA] Toyota - ";
export const EVERGREEN_TITLE_SUFFIX =
  " - Evergreen Display Banners - MC Assets In-market Status:";

export const EVERGREEN_STATUS_PREFIX = "Live from ";

/** Campaign type token stored on `campaigns.campaign_type` (not campaign name). */
export const NEWCOMER_CAMPAIGN_TYPE = "Newcomer";

/** True when `campaigns.campaign_type` is a Newcomer type (e.g. "Newcomer", "NEWCOMER JUNE"). */
export function isNewcomerCampaignType(campaignType: string): boolean {
  return campaignType.trim().toLowerCase().includes("newcomer");
}

/** True when `campaigns.campaign_type` is a GIAG type (e.g. "GIAG SEP"). */
export function isGiagCampaignType(campaignType: string): boolean {
  return campaignType.trim().toLowerCase().includes("giag");
}

/** True when `campaigns.campaign_type` is an ITTT type (not Newcomer). */
export function isItttCampaignType(campaignType: string): boolean {
  if (isNewcomerCampaignType(campaignType)) return false;
  return campaignType.trim().toLowerCase().includes("ittt");
}

/**
 * Evergreen region rows for a campaign type (sync fallback when DB type row missing).
 * Uses `campaigns.campaign_type` — never campaign name parsing.
 */
export function evergreenRegionLabelsForCampaignType(
  campaignType: string
): readonly string[] {
  if (isNewcomerCampaignType(campaignType)) {
    return EVERGREEN_REGION_LABELS_NEWCOMER;
  }
  return EVERGREEN_REGION_LABELS_ITTT;
}
