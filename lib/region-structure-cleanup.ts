import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_VARIANT } from "@/lib/variants";
import type { Database } from "@/types/database";

export type ExistingTemplateRegion = {
  region_name: string;
  parent_region_name: string | null;
};

export type RegionCleanupResult =
  | { ok: true }
  | { ok: false; error: string };

export type StructureReconcileResult =
  | { ok: true; removedCount: number }
  | { ok: false; error: string };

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

async function deleteStructuresByIds(
  supabase: SupabaseClient<Database>,
  structureIds: string[]
): Promise<RegionCleanupResult> {
  if (structureIds.length === 0) return { ok: true };

  const { data: trackerItems, error: itemsFetchError } = await supabase
    .from("campaign_tracker_items")
    .select("id")
    .in("campaign_structure_id", structureIds);

  if (itemsFetchError) return { ok: false, error: itemsFetchError.message };

  const trackerItemIds = (trackerItems ?? []).map((t) => t.id);

  if (trackerItemIds.length > 0) {
    const { error: historyError } = await supabase
      .from("campaign_tracker_history")
      .delete()
      .in("tracker_item_id", trackerItemIds);
    if (historyError) return { ok: false, error: historyError.message };
  }

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (itemsError) return { ok: false, error: itemsError.message };

  const { error: langError } = await supabase
    .from("campaign_structure_languages")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (langError) return { ok: false, error: langError.message };

  const { error: npError } = await supabase
    .from("campaign_structure_nameplates")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (npError) return { ok: false, error: npError.message };

  const { error: structError } = await supabase
    .from("campaign_structures")
    .delete()
    .in("id", structureIds);
  if (structError) return { ok: false, error: structError.message };

  return { ok: true };
}

/**
 * Delete generated structures (and tracker rows) for the given region names
 * across every campaign instance of a campaign type.
 */
export async function deleteCampaignStructuresForRegions(
  supabase: SupabaseClient<Database>,
  campaignTypeName: string,
  regionNames: string[]
): Promise<RegionCleanupResult> {
  if (regionNames.length === 0) return { ok: true };

  const { data: campaigns, error: campaignsError } = await supabase
    .from("campaigns")
    .select("id")
    .eq("campaign_type", campaignTypeName);

  if (campaignsError) return { ok: false, error: campaignsError.message };

  const campaignIds = (campaigns ?? []).map((c) => c.id);
  if (campaignIds.length === 0) return { ok: true };

  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id")
    .in("campaign_id", campaignIds)
    .in("region_name", regionNames);

  if (structFetchError) return { ok: false, error: structFetchError.message };

  return deleteStructuresByIds(
    supabase,
    (structures ?? []).map((s) => s.id)
  );
}

/** Remove stale structures for one campaign whose regions are no longer configured. */
export async function pruneCampaignStructuresForRegions(
  supabase: SupabaseClient<Database>,
  campaignId: string,
  keptRegionNames: string[]
): Promise<RegionCleanupResult> {
  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id, region_name")
    .eq("campaign_id", campaignId);

  if (structFetchError) return { ok: false, error: structFetchError.message };

  const kept = new Set(keptRegionNames);
  const staleIds = (structures ?? [])
    .filter((s) => !kept.has(s.region_name))
    .map((s) => s.id);

  return deleteStructuresByIds(supabase, staleIds);
}

/**
 * Remove generated structures (and cascaded children) whose
 * (region_name, tactic_id, variant) key is not in the desired Builder set.
 */
export async function pruneCampaignStructuresNotInDesiredSet(
  supabase: SupabaseClient<Database>,
  campaignId: string,
  desiredKeys: ReadonlySet<string>
): Promise<StructureReconcileResult> {
  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id, region_name, tactic_id, variant")
    .eq("campaign_id", campaignId);

  if (structFetchError) return { ok: false, error: structFetchError.message };

  const staleIds = (structures ?? [])
    .filter(
      (s) =>
        !desiredKeys.has(
          structureConfigKey(s.region_name, s.tactic_id, s.variant)
        )
    )
    .map((s) => s.id);

  const deleteResult = await deleteStructuresByIds(supabase, staleIds);
  if (!deleteResult.ok) return deleteResult;

  return { ok: true, removedCount: staleIds.length };
}
