import type { PacingCampaignTypeSlug } from "@/lib/pacing/campaign-type";

/** Pacing view slugs — one per campaign type, all backed by the same Google Sheet. */
export const ITTT_JULY_VIEW_SLUG = "ittt-july";
export const NEWCOMER_JULY_VIEW_SLUG = "newcomer-july";
export const PARTSERVICE_VIEW_SLUG = "partservice";

/** All pacing view slugs, in dashboard/nav display order. */
export const PACING_VIEW_SLUGS = [
  ITTT_JULY_VIEW_SLUG,
  NEWCOMER_JULY_VIEW_SLUG,
  PARTSERVICE_VIEW_SLUG,
] as const;

/** Display label per view slug — used for breadcrumbs/fallback labels only. */
export const PACING_VIEW_LABELS: Record<string, string> = {
  [ITTT_JULY_VIEW_SLUG]: "ITTT July",
  [NEWCOMER_JULY_VIEW_SLUG]: "Newcomer July",
  [PARTSERVICE_VIEW_SLUG]: "P&S",
};

/** View slug per campaign-type detection slug — used only by the sync layer. */
export const PACING_VIEW_SLUG_BY_CAMPAIGN_TYPE: Record<PacingCampaignTypeSlug, string> = {
  ittt: ITTT_JULY_VIEW_SLUG,
  newcomer: NEWCOMER_JULY_VIEW_SLUG,
  partservice: PARTSERVICE_VIEW_SLUG,
};

/**
 * Reporting regions per tactic — shared across all pacing campaign types.
 * Not Campaign Builder geography — sheet campaigns map directly to these.
 */
export const PACING_REPORTING_REGIONS: Record<string, readonly string[]> = {
  Display: ["OTDA", "SWOTDA", "NOTDA", "PRA", "VTDA", "BCITDA", "ATL"],
  "Demand Gen": ["OTDA", "SWOTDA", "NOTDA", "PRA", "VTDA", "BCITDA", "ATL"],
  Social: ["OTDA", "SWOTDA", "NOTDA", "PRA", "VTDA", "BCITDA", "ATL"],
  YouTube: ["OTDA", "SWOTDA", "NOTDA", "PRA", "VTDA", "ATL"],
};

/** Tactic display order on the 2×2 grid. */
export const PACING_TACTIC_ORDER = [
  "Display",
  "Demand Gen",
  "Social",
  "YouTube",
] as const;

/** Google Sheet worksheet names → tactic names. */
export const PACING_SHEET_TACTICS: Record<string, string> = {
  Display: "Display",
  "Demand Gen": "Demand Gen",
  Social: "Social",
  YouTube: "YouTube",
};

/** All reporting region tokens (longest first for name parsing). */
export const ALL_REPORTING_REGION_TOKENS = [
  ...new Set(Object.values(PACING_REPORTING_REGIONS).flat()),
].sort((a, b) => b.length - a.length);

export function reportingRegionsForTactic(tacticName: string): readonly string[] {
  return PACING_REPORTING_REGIONS[tacticName] ?? [];
}

export function tacticNameToSlug(tacticName: string): string {
  return tacticName.toLowerCase().replace(/\s+/g, "-");
}

export function tacticSlugToName(slug: string): string | null {
  const map: Record<string, string> = {
    display: "Display",
    "demand-gen": "Demand Gen",
    social: "Social",
    youtube: "YouTube",
  };
  return map[slug] ?? null;
}
