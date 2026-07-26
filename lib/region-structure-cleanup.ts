import type { SupabaseClient } from "@supabase/supabase-js";

import { toUserFacingDbError, type DbErrorLike } from "@/lib/errors/map-db-error";
import {
  collectRemovedStructureRegionNames,
  structureConfigKey,
  type ExistingTemplateRegion,
} from "@/lib/structure-config";
import type { Database } from "@/types/database";

export type { ExistingTemplateRegion };
export { collectRemovedStructureRegionNames, structureConfigKey };

export type RegionCleanupResult =
  | { ok: true }
  | { ok: false; error: string };

export type StructureReconcileResult =
  | { ok: true; removedCount: number }
  | { ok: false; error: string };

function ok(): { ok: true } {
  return { ok: true };
}

function failDb(
  error: DbErrorLike | null | undefined,
  fallback: string
): { ok: false; error: string } {
  return { ok: false, error: toUserFacingDbError(error, fallback) };
}

async function deleteStructuresByIds(
  supabase: SupabaseClient<Database>,
  structureIds: string[]
): Promise<RegionCleanupResult> {
  if (structureIds.length === 0) return ok();

  const { data: trackerItems, error: itemsFetchError } = await supabase
    .from("campaign_tracker_items")
    .select("id")
    .in("campaign_structure_id", structureIds);

  if (itemsFetchError) return failDb(itemsFetchError, "Failed to update campaign structures.");

  const trackerItemIds = (trackerItems ?? []).map((t) => t.id);

  if (trackerItemIds.length > 0) {
    const { error: historyError } = await supabase
      .from("campaign_tracker_history")
      .delete()
      .in("tracker_item_id", trackerItemIds);
    if (historyError) return failDb(historyError, "Failed to update campaign structures.");
  }

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (itemsError) return failDb(itemsError, "Failed to update campaign structures.");

  const { error: langError } = await supabase
    .from("campaign_structure_languages")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (langError) return failDb(langError, "Failed to update campaign structures.");

  const { error: npError } = await supabase
    .from("campaign_structure_nameplates")
    .delete()
    .in("campaign_structure_id", structureIds);
  if (npError) return failDb(npError, "Failed to update campaign structures.");

  const { error: structError } = await supabase
    .from("campaign_structures")
    .delete()
    .in("id", structureIds);
  if (structError) return failDb(structError, "Failed to update campaign structures.");

  return ok();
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
  if (regionNames.length === 0) return ok();

  const { data: campaigns, error: campaignsError } = await supabase
    .from("campaigns")
    .select("id")
    .eq("campaign_type", campaignTypeName);

  if (campaignsError) return failDb(campaignsError, "Failed to update campaign structures.");

  const campaignIds = (campaigns ?? []).map((c) => c.id);
  if (campaignIds.length === 0) return ok();

  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id")
    .in("campaign_id", campaignIds)
    .in("region_name", regionNames);

  if (structFetchError) return failDb(structFetchError, "Failed to update campaign structures.");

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

  if (structFetchError) return failDb(structFetchError, "Failed to update campaign structures.");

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

  if (structFetchError) return failDb(structFetchError, "Failed to update campaign structures.");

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
