/**
 * Pacing display-region rules — which regions to show/hide per type + tactic.
 *
 * ITTT YouTube has a single PAC campaign (no dedicated VTDA/BCITDA rows).
 * Those regions are omitted from the YouTube pacing UI so PAC is not duplicated.
 */

export type PacingDisplayRegionRule = {
  matchesCampaignType: (campaignType: string) => boolean;
  tacticName: string;
  /** Display regions that must not appear for this type/tactic. */
  omitRegions: readonly string[];
  /**
   * Region to insert when omitted pacific slots are replaced by a single
   * reporting campaign (ITTT YouTube → PAC).
   */
  insertRegion?: string;
  /** Insert after this region code when present; otherwise append. */
  insertAfter?: string;
};

function isItttCampaignType(campaignType: string): boolean {
  const t = campaignType.trim().toUpperCase();
  return t === "ITTT" || t.startsWith("ITTT ");
}

/**
 * Extensible omit rules. Add entries when other type/tactic combos share a
 * single reporting campaign and should not list empty regional slots.
 */
export const PACING_DISPLAY_REGION_OMIT_RULES: readonly PacingDisplayRegionRule[] =
  [
    {
      matchesCampaignType: isItttCampaignType,
      tacticName: "YouTube",
      omitRegions: ["VTDA", "BCITDA"],
      insertRegion: "PAC",
      insertAfter: "PRA",
    },
  ] as const;

/** True when this display region should be hidden for the type/tactic. */
export function shouldOmitPacingDisplayRegion(
  campaignType: string,
  tacticName: string,
  regionCode: string
): boolean {
  const region = regionCode.trim().toUpperCase();
  if (!region) return false;

  for (const rule of PACING_DISPLAY_REGION_OMIT_RULES) {
    if (rule.tacticName !== tacticName) continue;
    if (!rule.matchesCampaignType(campaignType)) continue;
    if (rule.omitRegions.includes(region)) return true;
  }
  return false;
}

/**
 * Filter a region list for display (overview cards, table sort order, sync
 * rollup slots). Does not change sheet import or budget calculations.
 *
 * For ITTT YouTube: drops VTDA/BCITDA and ensures a single PAC slot.
 */
export function filterPacingDisplayRegions(
  campaignType: string,
  tacticName: string,
  regions: readonly string[]
): string[] {
  const filtered = regions.filter(
    (region) => !shouldOmitPacingDisplayRegion(campaignType, tacticName, region)
  );

  for (const rule of PACING_DISPLAY_REGION_OMIT_RULES) {
    if (rule.tacticName !== tacticName) continue;
    if (!rule.matchesCampaignType(campaignType)) continue;
    if (!rule.insertRegion) continue;

    const insert = rule.insertRegion.toUpperCase();
    if (filtered.some((r) => r.trim().toUpperCase() === insert)) {
      return filtered;
    }

    const after = rule.insertAfter?.toUpperCase();
    if (after) {
      const idx = filtered.findIndex((r) => r.trim().toUpperCase() === after);
      if (idx >= 0) {
        const next = [...filtered];
        next.splice(idx + 1, 0, rule.insertRegion);
        return next;
      }
    }
    return [...filtered, rule.insertRegion];
  }

  return filtered;
}
