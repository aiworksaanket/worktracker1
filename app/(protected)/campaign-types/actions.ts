"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCampaignCascade } from "@/lib/campaign-delete";
import {
  actionOk,
  failFromDb,
  toCaughtActionFailure,
} from "@/lib/errors/action-result";

/** Standard Server Action result — kept local so "use server" exports stay concrete. */
export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };
import {
  collectRemovedStructureRegionNames,
  deleteCampaignStructuresForRegions,
} from "@/lib/region-structure-cleanup";
import { DEFAULT_VARIANT } from "@/lib/variants";

/**
 * Campaign Type management Server Actions (Phase 1).
 *
 * Every action re-verifies admin authorization on the server via
 * `requireAdmin()` — independent of any UI gating — because Server Actions are
 * directly reachable POST endpoints. The `campaign_types` RLS policy already
 * restricts writes to admins at the database layer; these checks add an
 * explicit application-layer guard and clean error messages (defense in depth).
 */

/** Campaign type names are normalized to trimmed UPPERCASE (e.g. "ITTT"). */
function normalizeTypeName(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Create a new campaign type. Returns the new id on success. */
export async function createCampaignType(name: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const clean = normalizeTypeName(name);
    if (!clean) return { ok: false, error: "Campaign type name is required." };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("campaign_types")
      .insert({ name: clean })
      .select("id")
      .single();

    if (error) {
      return failFromDb(
        error,
        { action: "createCampaignType" },
        error.code === "23505"
          ? "A campaign type with this name already exists."
          : "Failed to create the campaign type."
      );
    }

    revalidatePath("/campaign-builder");
    return actionOk(data.id);
  } catch (error) {
    return toCaughtActionFailure(error, { action: "createCampaignType" });
  }
}

/**
 * Rename a campaign type. Because `campaigns.campaign_type` stores the type
 * name as text (not a FK), existing campaigns are kept in sync so they are not
 * orphaned (preserves backward compatibility).
 */
export async function renameCampaignType(
  id: string,
  name: string
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const clean = normalizeTypeName(name);
    if (!clean) return { ok: false, error: "Campaign type name is required." };

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return { ok: false, error: "Campaign type not found." };
    }

    const oldName = existing.name;
    if (oldName === clean) return { ok: true, id };

    const { error: updateError } = await supabase
      .from("campaign_types")
      .update({ name: clean })
      .eq("id", id);

    if (updateError) {
      return failFromDb(
        updateError,
        { action: "renameCampaignType", campaignTypeId: id },
        updateError.code === "23505"
          ? "A campaign type with this name already exists."
          : "Failed to rename the campaign type."
      );
    }

    // Keep existing campaigns pointing at the renamed type.
    const { error: campaignSyncError } = await supabase
      .from("campaigns")
      .update({ campaign_type: clean })
      .eq("campaign_type", oldName);

    if (campaignSyncError) {
      return failFromDb(
        campaignSyncError,
        { action: "renameCampaignType.syncCampaigns", campaignTypeId: id },
        "Type renamed, but updating existing campaigns failed. Please try again."
      );
    }

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true, id };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignTypeAction" });
  }
}

/** Activate or deactivate (soft-disable) a campaign type. */
export async function setCampaignTypeActive(
  id: string,
  active: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();
    const { error } = await supabase
      .from("campaign_types")
      .update({ active })
      .eq("id", id);

    if (error) {
      return failFromDb(
        error,
        { action: "setCampaignTypeActive", campaignTypeId: id },
        "Failed to update campaign type status."
      );
    }

    revalidatePath("/campaign-builder");
    return actionOk(id);
  } catch (error) {
    return toCaughtActionFailure(error, { action: "setCampaignTypeActive" });
  }
}

/**
 * Delete a campaign type, its template rows, and every campaign instance that
 * uses the type — regardless of campaign status or date range.
 */
export async function deleteCampaignType(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return { ok: false, error: "Campaign type not found." };
    }

    const { data: campaigns, error: campaignsError } = await supabase
      .from("campaigns")
      .select("id")
      .eq("campaign_type", existing.name);

    if (campaignsError) {
      return failFromDb(
        campaignsError,
        { action: "deleteCampaignType", campaignTypeId: id },
        "Failed to load campaigns for this type."
      );
    }

    for (const campaign of campaigns ?? []) {
      const result = await deleteCampaignCascade(supabase, campaign.id);
      if (!result.ok) return result;
    }

    const { error: deleteError } = await supabase
      .from("campaign_types")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return failFromDb(
        deleteError,
        { action: "deleteCampaignType", campaignTypeId: id },
        "Failed to delete the campaign type."
      );
    }

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignTypeAction" });
  }
}

/** One region's desired template state, sent from the Campaign Type Builder. */
export type TemplateRegionInput = {
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  /** tacticId+variant → language IDs for this region/tactic/variant. */
  tacticLanguages: { tacticId: string; variant?: string; languageIds: string[] }[];
  /** tacticId+variant → nameplate IDs to assign as defaults for this region/tactic/variant. */
  tacticNameplates: { tacticId: string; variant?: string; nameplateIds: string[] }[];
};

/**
 * Persist a campaign type's template (regions + tactic-specific languages/nameplates).
 *
 * Regions in the payload are upserted; regions removed in the builder are
 * deleted from the database (cascade removes their languages and nameplates).
 */
export async function saveCampaignTypeTemplate(
  campaignTypeId: string,
  regions: TemplateRegionInput[],
  campaignId?: string,
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();
    const keptRegionNames = new Set<string>();

    const { data: campaignType, error: typeError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", campaignTypeId)
      .single();

    if (typeError || !campaignType) {
      return { ok: false, error: "Campaign type not found." };
    }

    for (const region of regions) {
      const name = region.region_name.trim().toUpperCase();
      if (!name) continue;
      keptRegionNames.add(name);

      const { data: regionRow, error: regionError } = await supabase
        .from("campaign_type_regions")
        .upsert(
          {
            campaign_type_id: campaignTypeId,
            region_name: name,
            parent_region_name: region.parent_region_name,
            sort_order: region.sort_order,
          },
          { onConflict: "campaign_type_id,region_name" }
        )
        .select("id")
        .single();

      if (regionError || !regionRow) {
        return failFromDb(
          regionError,
          { action: "saveCampaignTypeTemplate", campaignTypeId },
          `Failed to save region "${name}".`
        );
      }

      // Clear legacy region-wide languages (superseded by tactic-specific rows).
      const { error: deleteLegacyLangError } = await supabase
        .from("campaign_type_region_languages")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (deleteLegacyLangError) {
        return failFromDb(
          deleteLegacyLangError,
          { action: "saveCampaignTypeTemplate", campaignTypeId },
          `Failed to update languages for "${name}".`
        );
      }

      // Tactic-language defaults: replace the full set for this region so stale
      // tactic/variant rows (e.g. removed languages) do not survive a save.
      const { error: clearLangError } = await supabase
        .from("campaign_type_region_tactic_languages")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (clearLangError) {
        return failFromDb(
          clearLangError,
          { action: "saveCampaignTypeTemplate", campaignTypeId },
          `Failed to update languages for "${name}".`
        );
      }

      const langRows = region.tacticLanguages.flatMap(
        ({ tacticId, variant: rawVariant, languageIds }) => {
          const vr = rawVariant?.trim() || DEFAULT_VARIANT;
          return languageIds.map((language_id) => ({
            campaign_type_region_id: regionRow.id,
            tactic_id: tacticId,
            variant: vr,
            language_id,
          }));
        },
      );

      if (langRows.length > 0) {
        const { error: insLangError } = await supabase
          .from("campaign_type_region_tactic_languages")
          .insert(langRows);

        if (insLangError) {
          return failFromDb(
            insLangError,
            { action: "saveCampaignTypeTemplate", campaignTypeId },
            `Failed to set languages for "${name}".`
          );
        }
      }

      // Tactic-nameplate defaults: replace the full set for this region.
      const { error: clearNpError } = await supabase
        .from("campaign_type_region_tactic_nameplates")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (clearNpError) {
        return failFromDb(
          clearNpError,
          { action: "saveCampaignTypeTemplate", campaignTypeId },
          `Failed to update nameplates for "${name}".`
        );
      }

      const npRows = region.tacticNameplates.flatMap(
        ({ tacticId, variant: rawVariant, nameplateIds }) => {
          const vr = rawVariant?.trim() || DEFAULT_VARIANT;
          return nameplateIds.map((nameplate_id) => ({
            campaign_type_region_id: regionRow.id,
            tactic_id: tacticId,
            variant: vr,
            nameplate_id,
          }));
        },
      );

      if (npRows.length > 0) {
        const { error: insNpError } = await supabase
          .from("campaign_type_region_tactic_nameplates")
          .insert(npRows);

        if (insNpError) {
          return failFromDb(
            insNpError,
            { action: "saveCampaignTypeTemplate", campaignTypeId },
            `Failed to save nameplates for "${name}".`
          );
        }
      }
    }

    const { data: existingRegions, error: listError } = await supabase
      .from("campaign_type_regions")
      .select("id, region_name, parent_region_name")
      .eq("campaign_type_id", campaignTypeId);

    if (listError) {
      return failFromDb(
        listError,
        { action: "saveCampaignTypeTemplate", campaignTypeId },
        "Failed to load campaign type regions."
      );
    }

    const removedStructureRegions = collectRemovedStructureRegionNames(
      existingRegions ?? [],
      keptRegionNames
    );

    if (removedStructureRegions.length > 0) {
      const cleanup = await deleteCampaignStructuresForRegions(
        supabase,
        campaignType.name,
        removedStructureRegions
      );
      if (!cleanup.ok) return cleanup;
    }

    for (const row of existingRegions ?? []) {
      if (keptRegionNames.has(row.region_name)) continue;

      const { error: deleteRegionError } = await supabase
        .from("campaign_type_regions")
        .delete()
        .eq("id", row.id);

      if (deleteRegionError) {
        return failFromDb(
          deleteRegionError,
          { action: "saveCampaignTypeTemplate", campaignTypeId },
          `Failed to remove region "${row.region_name}".`
        );
      }
    }

    revalidatePath(`/campaign-types/${campaignTypeId}`);
    revalidatePath("/campaign-builder");
    revalidatePath("/campaign-builder", "layout");
    if (campaignId) {
      revalidatePath(`/campaign-builder/${campaignId}`);
    }
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignTypeAction" });
  }
}
