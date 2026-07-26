import type { SupabaseClient } from "@supabase/supabase-js";

import { toUserFacingDbError, type DbErrorLike } from "@/lib/errors/map-db-error";
import type { Database } from "@/types/database";

function ok(): { ok: true } {
  return { ok: true };
}

function failDb(
  error: DbErrorLike | null | undefined,
  fallback: string
): { ok: false; error: string } {
  return { ok: false, error: toUserFacingDbError(error, fallback) };
}


export type StructureSyncResult =
  | { ok: true }
  | { ok: false; error: string };

/**
 * Align generated structure children (languages, nameplates, tracker items)
 * with the builder configuration. Removes deselected rows so Work Tracker
 * stays in sync with Campaign Builder saves/generates.
 */
export async function syncCampaignStructureChildren(
  supabase: SupabaseClient<Database>,
  structureId: string,
  campaignId: string,
  languageIds: string[],
  nameplateIds: string[],
): Promise<StructureSyncResult> {
  const desiredLangs = new Set(languageIds);
  const desiredNps = new Set(nameplateIds);

  const { data: existingLangs, error: langsFetchError } = await supabase
    .from("campaign_structure_languages")
    .select("language_id")
    .eq("campaign_structure_id", structureId);

  if (langsFetchError) return failDb(langsFetchError, "Failed to sync campaign structure.");

  const langsToRemove = (existingLangs ?? [])
    .map((row) => row.language_id)
    .filter((id) => !desiredLangs.has(id));

  if (langsToRemove.length > 0) {
    const { error: delLangError } = await supabase
      .from("campaign_structure_languages")
      .delete()
      .eq("campaign_structure_id", structureId)
      .in("language_id", langsToRemove);
    if (delLangError) return failDb(delLangError, "Failed to sync campaign structure.");
  }

  const haveLangs = new Set(
    (existingLangs ?? [])
      .map((row) => row.language_id)
      .filter((id) => desiredLangs.has(id)),
  );
  const langsToInsert = languageIds.filter((id) => !haveLangs.has(id));

  if (langsToInsert.length > 0) {
    const { error: insLangError } = await supabase
      .from("campaign_structure_languages")
      .insert(
        langsToInsert.map((language_id) => ({
          campaign_structure_id: structureId,
          language_id,
        })),
      );
    if (insLangError) return failDb(insLangError, "Failed to sync campaign structure.");
  }

  const { data: existingNps, error: npsFetchError } = await supabase
    .from("campaign_structure_nameplates")
    .select("nameplate_id")
    .eq("campaign_structure_id", structureId);

  if (npsFetchError) return failDb(npsFetchError, "Failed to sync campaign structure.");

  const npsToRemove = (existingNps ?? [])
    .map((row) => row.nameplate_id)
    .filter((id) => !desiredNps.has(id));

  if (npsToRemove.length > 0) {
    const { error: delNpError } = await supabase
      .from("campaign_structure_nameplates")
      .delete()
      .eq("campaign_structure_id", structureId)
      .in("nameplate_id", npsToRemove);
    if (delNpError) return failDb(delNpError, "Failed to sync campaign structure.");
  }

  const haveNps = new Set(
    (existingNps ?? [])
      .map((row) => row.nameplate_id)
      .filter((id) => desiredNps.has(id)),
  );
  const npsToInsert = nameplateIds.filter((id) => !haveNps.has(id));

  if (npsToInsert.length > 0) {
    const { error: insNpError } = await supabase
      .from("campaign_structure_nameplates")
      .insert(
        npsToInsert.map((nameplate_id) => ({
          campaign_structure_id: structureId,
          nameplate_id,
        })),
      );
    if (insNpError) return failDb(insNpError, "Failed to sync campaign structure.");
  }

  const { data: existingItems, error: itemsFetchError } = await supabase
    .from("campaign_tracker_items")
    .select("id, language_id, nameplate_id")
    .eq("campaign_structure_id", structureId);

  if (itemsFetchError) return failDb(itemsFetchError, "Failed to sync campaign structure.");

  const staleItemIds = (existingItems ?? [])
    .filter(
      (item) =>
        !desiredLangs.has(item.language_id) ||
        !desiredNps.has(item.nameplate_id),
    )
    .map((item) => item.id);

  if (staleItemIds.length > 0) {
    const { error: historyError } = await supabase
      .from("campaign_tracker_history")
      .delete()
      .in("tracker_item_id", staleItemIds);
    if (historyError) return failDb(historyError, "Failed to sync campaign structure.");

    const { error: itemsError } = await supabase
      .from("campaign_tracker_items")
      .delete()
      .in("id", staleItemIds);
    if (itemsError) return failDb(itemsError, "Failed to sync campaign structure.");
  }

  const trackerRows = nameplateIds.flatMap((nameplateId) =>
    languageIds.map((languageId) => ({
      campaign_structure_id: structureId,
      campaign_id: campaignId,
      nameplate_id: nameplateId,
      language_id: languageId,
      status: "pending" as const,
    })),
  );

  if (trackerRows.length > 0) {
    const { error: trackerError } = await supabase
      .from("campaign_tracker_items")
      .upsert(trackerRows, {
        onConflict: "campaign_structure_id,nameplate_id,language_id",
        ignoreDuplicates: true,
      });
    if (trackerError) return failDb(trackerError, "Failed to sync campaign structure.");
  }

  return ok();
}
