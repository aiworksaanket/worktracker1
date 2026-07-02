/**
 * Tactic-specific language helpers for the Campaign Builder.
 *
 * Languages are stored per (region, tactic, variant) — the same granularity as
 * nameplates. Legacy region-level rows in `campaign_type_region_languages` are
 * migrated in-memory on load when no tactic-specific rows exist yet.
 */

import {
  DEFAULT_VARIANT,
  variantKey,
  variantsForTactic,
} from "@/lib/variants";

export type TacticLangRow = {
  campaign_type_region_id: string;
  tactic_id: string;
  variant: string;
  language_id: string;
};

type TacticRef = { id: string; name: string };

/**
 * Build variantKey → language IDs for one template region.
 * Falls back to legacy region-level languages copied into each tactic key.
 */
export function buildTacticLangIdsForRegion(
  legacyLangIds: string[],
  tacticLangRows: TacticLangRow[],
  regionId: string,
  tacticNameplateIds: Record<string, string[]>,
  allTactics: TacticRef[]
): Record<string, string[]> {
  const result: Record<string, string[]> = {};

  for (const row of tacticLangRows) {
    if (row.campaign_type_region_id !== regionId) continue;
    const key = variantKey(row.tactic_id, row.variant ?? DEFAULT_VARIANT);
    if (!result[key]) result[key] = [];
    result[key].push(row.language_id);
  }

  if (Object.keys(result).length > 0) return result;

  if (legacyLangIds.length === 0) return result;

  const npKeys = Object.keys(tacticNameplateIds);
  const keysToSeed =
    npKeys.length > 0
      ? npKeys
      : allTactics.flatMap((t) =>
          variantsForTactic(t.name).map((v) => variantKey(t.id, v))
        );

  for (const key of keysToSeed) {
    result[key] = [...legacyLangIds];
  }

  return result;
}

export function regionHasLanguages(tacticLangIds: Record<string, string[]>): boolean {
  return Object.values(tacticLangIds).some((ids) => ids.length > 0);
}

export function countRegionLanguages(tacticLangIds: Record<string, string[]>): number {
  return Object.values(tacticLangIds).reduce((sum, ids) => sum + ids.length, 0);
}

export function cloneTacticLangIdsMap(
  source: Map<string, Set<string>>
): Map<string, Set<string>> {
  return new Map(
    [...source.entries()].map(([key, ids]) => [key, new Set(ids)])
  );
}
