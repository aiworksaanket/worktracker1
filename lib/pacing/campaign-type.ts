/**
 * Campaign type detection for the Pacing module.
 *
 * Detection happens ONCE, here, during Google Sheet sync
 * (see lib/pacing-sync/run-sync.ts). UI components must never re-derive
 * campaign type from a campaign name — they only read the already-synced
 * `campaign_type` / `pacing_view_id` values from Supabase.
 *
 * Rules (substring match on Campaign Name, case-insensitive):
 *   ITTT        → contains "JanDec"
 *   Newcomer    → contains "Newcomer"
 *   P&S         → contains "Partservice"
 *
 * Example names:
 *   Multicultural_TDA_Retail_2026_JanDec_ITTT_Display_...      → ITTT
 *   Multicultural_TDA_Retail_2026_AprSep_Newcomer_Display_...  → Newcomer
 *   Multicultural_TDA_Partservice_2026_...                     → P&S
 */

/** Internal slug used for URLs and lookups — not stored in the DB. */
export type PacingCampaignTypeSlug = "ittt" | "newcomer" | "partservice";

/** Human-readable label — matches `pacing_views.campaign_type` in Supabase. */
export const PACING_CAMPAIGN_TYPE_LABELS: Record<PacingCampaignTypeSlug, string> = {
  ittt: "ITTT",
  newcomer: "Newcomer",
  partservice: "P&S",
};

/**
 * Detection rules in priority order. Order matters only if tokens could ever
 * overlap in a single campaign name; today they are mutually exclusive.
 */
const DETECTION_RULES: { slug: PacingCampaignTypeSlug; tokens: string[] }[] = [
  { slug: "newcomer", tokens: ["newcomer"] },
  {
    slug: "partservice",
    tokens: ["partservice", "p&s", "parts & service", "parts and service"],
  },
  { slug: "ittt", tokens: ["jandec", "ittt"] },
];

/**
 * Detect the campaign type from a raw Google Sheet campaign name.
 * Returns null when the name matches none of the known campaign types —
 * such rows are skipped during sync (not imported into any pacing view).
 */
export function detectCampaignTypeFromName(
  campaignName: string
): PacingCampaignTypeSlug | null {
  const lower = campaignName.toLowerCase();
  for (const rule of DETECTION_RULES) {
    if (rule.tokens.some((token) => lower.includes(token))) return rule.slug;
  }
  return null;
}

/** Convenience: detect and return the DB-facing label directly, or null. */
export function detectCampaignTypeLabelFromName(campaignName: string): string | null {
  const slug = detectCampaignTypeFromName(campaignName);
  return slug ? PACING_CAMPAIGN_TYPE_LABELS[slug] : null;
}
