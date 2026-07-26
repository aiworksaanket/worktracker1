import { DEFAULT_VARIANT } from "@/lib/variants";

export type ExistingTemplateRegion = {
  region_name: string;
  parent_region_name: string | null;
};

/** Stable key for a generated structure: (region_name, tactic_id, variant). */
export function structureConfigKey(
  regionName: string,
  tacticId: string,
  variant?: string | null
): string {
  const normalizedVariant = variant?.trim() || DEFAULT_VARIANT;
  return `${regionName}\u0000${tacticId}\u0000${normalizedVariant}`;
}

/**
 * Region names whose generated structures should be removed when dropped from
 * a campaign type template. Includes sub-regions when their parent is removed.
 */
export function collectRemovedStructureRegionNames(
  existing: ExistingTemplateRegion[],
  keptRegionNames: Set<string>
): string[] {
  const removed = new Set<string>();

  for (const row of existing) {
    if (keptRegionNames.has(row.region_name)) continue;
    removed.add(row.region_name);
    if (row.parent_region_name === null) {
      for (const child of existing) {
        if (child.parent_region_name === row.region_name) {
          removed.add(child.region_name);
        }
      }
    }
  }

  return [...removed];
}
