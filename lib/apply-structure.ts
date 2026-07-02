/**
 * Apply Structure — pure helpers for copying Languages and Nameplates between
 * regions in the Campaign Builder. Operates on local builder state only;
 * persistence uses the existing save/generate flows.
 */

import { SOCIAL_TACTIC_NAME, variantKey, variantsForTactic } from "@/lib/variants";
import { cloneTacticLangIdsMap } from "@/lib/tactic-languages";
import type { Tactic } from "@/types/database";

export type ApplyMode = "merge" | "replace";

export type RegionStructureState = {
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  /** Key: variantKey(tacticId, variant) → language IDs. */
  tacticLangIds: Map<string, Set<string>>;
  tacticNameplateIds: Map<string, Set<string>>;
};

export type TacticCopyOption = {
  /** variantKey(tacticId, variant) */
  key: string;
  label: string;
  tacticId: string;
  variant: string;
};

export type ApplyStructureInput = {
  sourceRegionName: string;
  destinationRegionNames: string[];
  tacticKeys: string[];
  copyLanguages: boolean;
  copyNameplates: boolean;
  mode: ApplyMode;
};

export type ApplyStructurePreview = {
  sourceLabel: string;
  destinationLabels: string[];
  mode: ApplyMode;
  copyLanguages: boolean;
  copyNameplates: boolean;
  languageCount: number;
  /** Per selected tactic key — nameplate counts from source. */
  tacticSummaries: { label: string; nameplateCount: number; languageCount: number }[];
};

/** Build selectable tactic rows (Social expands to variant rows). */
export function buildTacticCopyOptions(tactics: Tactic[]): TacticCopyOption[] {
  const options: TacticCopyOption[] = [];
  for (const t of tactics) {
    for (const variant of variantsForTactic(t.name)) {
      const label =
        t.name === SOCIAL_TACTIC_NAME
          ? `${t.name} - ${variant}`
          : t.name;
      options.push({
        key: variantKey(t.id, variant),
        label,
        tacticId: t.id,
        variant,
      });
    }
  }
  return options;
}

function cloneRegion<T extends RegionStructureState>(r: T): T {
  return {
    ...r,
    tacticLangIds: cloneTacticLangIdsMap(r.tacticLangIds),
    tacticNameplateIds: new Map(
      [...r.tacticNameplateIds.entries()].map(([k, v]) => [k, new Set(v)])
    ),
  };
}

function sourcePathLabel(
  region: RegionStructureState,
  typeName: string
): string {
  if (region.parent_region_name) {
    return `${region.parent_region_name} → ${region.region_name}`;
  }
  return `${typeName} → ${region.region_name}`;
}

export function buildApplyStructurePreview(
  regions: RegionStructureState[],
  typeName: string,
  tacticOptions: TacticCopyOption[],
  input: ApplyStructureInput
): ApplyStructurePreview | null {
  const source = regions.find((r) => r.region_name === input.sourceRegionName);
  if (!source) return null;

  const optionByKey = new Map(tacticOptions.map((o) => [o.key, o]));
  const tacticSummaries = input.tacticKeys
    .map((key) => {
      const opt = optionByKey.get(key);
      if (!opt) return null;
      return {
        label: opt.label,
        nameplateCount: source.tacticNameplateIds.get(key)?.size ?? 0,
        languageCount: source.tacticLangIds.get(key)?.size ?? 0,
      };
    })
    .filter(
      (x): x is { label: string; nameplateCount: number; languageCount: number } =>
        x !== null
    );

  const destinationLabels = input.destinationRegionNames.map((name) => {
    const dest = regions.find((r) => r.region_name === name);
    if (!dest) return name;
    return sourcePathLabel(dest, typeName);
  });

  const languageCount = input.copyLanguages
    ? input.tacticKeys.reduce(
        (sum, key) => sum + (source.tacticLangIds.get(key)?.size ?? 0),
        0
      )
    : 0;

  return {
    sourceLabel: sourcePathLabel(source, typeName),
    destinationLabels,
    mode: input.mode,
    copyLanguages: input.copyLanguages,
    copyNameplates: input.copyNameplates,
    languageCount,
    tacticSummaries,
  };
}

/** All regions except the source, grouped like the sidebar (top-level + sub-regions). */
export function destinationRegionGroups(
  regions: RegionStructureState[],
  sourceRegionName: string
): { parent: string | null; label: string; regions: RegionStructureState[] }[] {
  const order: (string | null)[] = [];
  const map = new Map<string | null, RegionStructureState[]>();
  const groupFirstOrder = new Map<string | null, number>();

  for (const r of regions) {
    if (r.region_name === sourceRegionName) continue;
    const key = r.parent_region_name;
    if (!map.has(key)) {
      order.push(key);
      map.set(key, []);
      groupFirstOrder.set(key, r.sort_order);
    }
    map.get(key)!.push(r);
  }

  return order
    .sort((a, b) => {
      const oa = groupFirstOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
      const ob = groupFirstOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
      return oa !== ob ? oa - ob : String(a).localeCompare(String(b));
    })
    .map((parent) => ({
      parent,
      label: parent ?? "Regions",
      regions: (map.get(parent) ?? []).sort(
        (a, b) =>
          a.sort_order - b.sort_order || a.region_name.localeCompare(b.region_name)
      ),
    }));
}

/** Every region name that can receive a copied structure (all except source). */
export function allDestinationRegionNames(
  regions: RegionStructureState[],
  sourceRegionName: string
): string[] {
  return regions
    .filter((r) => r.region_name !== sourceRegionName)
    .sort(
      (a, b) => a.sort_order - b.sort_order || a.region_name.localeCompare(b.region_name)
    )
    .map((r) => r.region_name);
}

/**
 * Copy Languages and/or Nameplates from source to destinations.
 * Languages copy per selected tactic key only — never across tactics.
 */
export function applyStructureToRegions<T extends RegionStructureState>(
  regions: T[],
  input: ApplyStructureInput
): T[] {
  const source = regions.find((r) => r.region_name === input.sourceRegionName);
  if (!source) return regions;

  const destSet = new Set(input.destinationRegionNames);
  if (destSet.size === 0) return regions;

  return regions.map((region) => {
    if (!destSet.has(region.region_name)) return region;

    const next = cloneRegion(region);

    for (const key of input.tacticKeys) {
      if (input.copyLanguages) {
        const sourceLangs = source.tacticLangIds.get(key) ?? new Set<string>();

        if (input.mode === "replace") {
          next.tacticLangIds.set(key, new Set(sourceLangs));
        } else {
          const existing = next.tacticLangIds.get(key) ?? new Set<string>();
          const merged = new Set(existing);
          for (const id of sourceLangs) merged.add(id);
          next.tacticLangIds.set(key, merged);
        }
      }

      if (input.copyNameplates) {
        const sourceNps = source.tacticNameplateIds.get(key) ?? new Set<string>();

        if (input.mode === "replace") {
          next.tacticNameplateIds.set(key, new Set(sourceNps));
        } else {
          const existing = next.tacticNameplateIds.get(key) ?? new Set<string>();
          const merged = new Set(existing);
          for (const id of sourceNps) merged.add(id);
          next.tacticNameplateIds.set(key, merged);
        }
      }
    }

    return next;
  });
}

export function canApplyStructure(input: ApplyStructureInput): boolean {
  if (input.destinationRegionNames.length === 0) return false;
  if (!input.copyLanguages && !input.copyNameplates) return false;
  if (input.tacticKeys.length === 0) return false;
  return true;
}
