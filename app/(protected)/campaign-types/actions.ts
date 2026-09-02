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
import {
  collectRemovedStructureRegionNames,
  deleteCampaignStructuresForRegions,
} from "@/lib/region-structure-cleanup";
import { DEFAULT_VARIANT } from "@/lib/variants";
import {
  optionalParentRegion,
  requireCampaignTypeName,
  requireRegionName,
} from "@/lib/validation/domain";
import {
  requireBoolean,
  requireInteger,
  requireUuid,
  requireUuidList,
} from "@/lib/validation/primitives";

/** Standard Server Action result — kept local so "use server" exports stay concrete. */
export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

/**
 * Campaign Type management Server Actions.
 *
 * Every action re-verifies admin authorization on the server via
 * `requireAdmin()` — independent of any UI gating — because Server Actions are
 * directly reachable POST endpoints. The `campaign_types` RLS policy already
 * restricts writes to admins at the database layer; these checks add an
 * explicit application-layer guard and clean error messages (defense in depth).
 */

/** Create a new campaign type. Returns the new id on success. */
export async function createCampaignType(name: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const clean = requireCampaignTypeName(name);
    if (!clean.ok) return { ok: false, error: clean.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("campaign_types")
      .insert({ name: clean.value })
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

    const typeId = requireUuid(id, "campaign type");
    if (!typeId.ok) return { ok: false, error: typeId.error };

    const clean = requireCampaignTypeName(name);
    if (!clean.ok) return { ok: false, error: clean.error };

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", typeId.value)
      .single();

    if (fetchError || !existing) {
      return { ok: false, error: "Campaign type not found." };
    }

    const oldName = existing.name;
    if (oldName === clean.value) return { ok: true, id: typeId.value };

    const { error: updateError } = await supabase
      .from("campaign_types")
      .update({ name: clean.value })
      .eq("id", typeId.value);

    if (updateError) {
      return failFromDb(
        updateError,
        { action: "renameCampaignType", campaignTypeId: typeId.value },
        updateError.code === "23505"
          ? "A campaign type with this name already exists."
          : "Failed to rename the campaign type."
      );
    }

    // Keep existing campaigns pointing at the renamed type.
    const { error: campaignSyncError } = await supabase
      .from("campaigns")
      .update({ campaign_type: clean.value })
      .eq("campaign_type", oldName);

    if (campaignSyncError) {
      return failFromDb(
        campaignSyncError,
        {
          action: "renameCampaignType.syncCampaigns",
          campaignTypeId: typeId.value,
        },
        "Type renamed, but updating existing campaigns failed. Please try again."
      );
    }

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true, id: typeId.value };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "renameCampaignType" });
  }
}

/** Activate or deactivate (soft-disable) a campaign type. */
export async function setCampaignTypeActive(
  id: string,
  active: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const typeId = requireUuid(id, "campaign type");
    if (!typeId.ok) return { ok: false, error: typeId.error };
    const activeFlag = requireBoolean(active, "active flag");
    if (!activeFlag.ok) return { ok: false, error: activeFlag.error };

    const supabase = await createClient();
    const { error } = await supabase
      .from("campaign_types")
      .update({ active: activeFlag.value })
      .eq("id", typeId.value);

    if (error) {
      return failFromDb(
        error,
        { action: "setCampaignTypeActive", campaignTypeId: typeId.value },
        "Failed to update campaign type status."
      );
    }

    revalidatePath("/campaign-builder");
    return actionOk(typeId.value);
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

    const typeId = requireUuid(id, "campaign type");
    if (!typeId.ok) return { ok: false, error: typeId.error };

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", typeId.value)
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
        { action: "deleteCampaignType", campaignTypeId: typeId.value },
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
      .eq("id", typeId.value);

    if (deleteError) {
      return failFromDb(
        deleteError,
        { action: "deleteCampaignType", campaignTypeId: typeId.value },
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

    const typeId = requireUuid(campaignTypeId, "campaign type");
    if (!typeId.ok) return { ok: false, error: typeId.error };

    if (campaignId !== undefined && campaignId !== null && campaignId !== "") {
      const campId = requireUuid(campaignId, "campaign");
      if (!campId.ok) return { ok: false, error: campId.error };
    }

    if (!Array.isArray(regions)) {
      return { ok: false, error: "Invalid template payload." };
    }
    if (regions.length > 500) {
      return { ok: false, error: "Too many regions in one save." };
    }

    // Validate the full payload before writing.
    type ValidatedRegion = {
      name: string;
      parent: string | null;
      sortOrder: number;
      tacticLanguages: {
        tacticId: string;
        variant: string;
        languageIds: string[];
      }[];
      tacticNameplates: {
        tacticId: string;
        variant: string;
        nameplateIds: string[];
      }[];
    };
    const validated: ValidatedRegion[] = [];

    for (const region of regions) {
      const rawName =
        typeof region?.region_name === "string" ? region.region_name.trim() : "";
      if (!rawName) continue;

      const name = requireRegionName(rawName);
      if (!name.ok) return { ok: false, error: name.error };

      const parent = optionalParentRegion(region.parent_region_name);
      if (!parent.ok) return { ok: false, error: parent.error };

      const sortOrder = requireInteger(region.sort_order, "sort order");
      if (!sortOrder.ok) return { ok: false, error: sortOrder.error };

      if (!Array.isArray(region.tacticLanguages) || !Array.isArray(region.tacticNameplates)) {
        return { ok: false, error: `Invalid tactic config for "${name.value}".` };
      }

      const tacticLanguages: ValidatedRegion["tacticLanguages"] = [];
      for (const row of region.tacticLanguages) {
        const tacticId = requireUuid(row?.tacticId, "tactic");
        if (!tacticId.ok) return { ok: false, error: tacticId.error };
        const languageIds = requireUuidList(row?.languageIds ?? [], "language");
        if (!languageIds.ok) return { ok: false, error: languageIds.error };
        const variant =
          typeof row?.variant === "string" && row.variant.trim()
            ? row.variant.trim()
            : DEFAULT_VARIANT;
        if (variant.length > 80) {
          return { ok: false, error: "Variant must be 80 characters or fewer." };
        }
        tacticLanguages.push({
          tacticId: tacticId.value,
          variant,
          languageIds: languageIds.value,
        });
      }

      const tacticNameplates: ValidatedRegion["tacticNameplates"] = [];
      for (const row of region.tacticNameplates) {
        const tacticId = requireUuid(row?.tacticId, "tactic");
        if (!tacticId.ok) return { ok: false, error: tacticId.error };
        const nameplateIds = requireUuidList(row?.nameplateIds ?? [], "nameplate");
        if (!nameplateIds.ok) return { ok: false, error: nameplateIds.error };
        const variant =
          typeof row?.variant === "string" && row.variant.trim()
            ? row.variant.trim()
            : DEFAULT_VARIANT;
        if (variant.length > 80) {
          return { ok: false, error: "Variant must be 80 characters or fewer." };
        }
        tacticNameplates.push({
          tacticId: tacticId.value,
          variant,
          nameplateIds: nameplateIds.value,
        });
      }

      validated.push({
        name: name.value,
        parent: parent.value,
        sortOrder: sortOrder.value,
        tacticLanguages,
        tacticNameplates,
      });
    }

    const supabase = await createClient();
    const keptRegionNames = new Set<string>();

    const { data: campaignType, error: typeError } = await supabase
      .from("campaign_types")
      .select("name")
      .eq("id", typeId.value)
      .single();

    if (typeError || !campaignType) {
      return { ok: false, error: "Campaign type not found." };
    }

    for (const region of validated) {
      keptRegionNames.add(region.name);

      const { data: regionRow, error: regionError } = await supabase
        .from("campaign_type_regions")
        .upsert(
          {
            campaign_type_id: typeId.value,
            region_name: region.name,
            parent_region_name: region.parent,
            sort_order: region.sortOrder,
          },
          { onConflict: "campaign_type_id,region_name" }
        )
        .select("id")
        .single();

      if (regionError || !regionRow) {
        return failFromDb(
          regionError,
          { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
          `Failed to save region "${region.name}".`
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
          { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
          `Failed to update languages for "${region.name}".`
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
          { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
          `Failed to update languages for "${region.name}".`
        );
      }

      const langRows = region.tacticLanguages.flatMap(
        ({ tacticId, variant, languageIds }) =>
          languageIds.map((language_id) => ({
            campaign_type_region_id: regionRow.id,
            tactic_id: tacticId,
            variant,
            language_id,
          }))
      );

      if (langRows.length > 0) {
        const { error: insLangError } = await supabase
          .from("campaign_type_region_tactic_languages")
          .insert(langRows);

        if (insLangError) {
          return failFromDb(
            insLangError,
            { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
            `Failed to set languages for "${region.name}".`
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
          { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
          `Failed to update nameplates for "${region.name}".`
        );
      }

      const npRows = region.tacticNameplates.flatMap(
        ({ tacticId, variant, nameplateIds }) =>
          nameplateIds.map((nameplate_id) => ({
            campaign_type_region_id: regionRow.id,
            tactic_id: tacticId,
            variant,
            nameplate_id,
          }))
      );

      if (npRows.length > 0) {
        const { error: insNpError } = await supabase
          .from("campaign_type_region_tactic_nameplates")
          .insert(npRows);

        if (insNpError) {
          return failFromDb(
            insNpError,
            { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
            `Failed to save nameplates for "${region.name}".`
          );
        }
      }
    }

    const { data: existingRegions, error: listError } = await supabase
      .from("campaign_type_regions")
      .select("id, region_name, parent_region_name")
      .eq("campaign_type_id", typeId.value);

    if (listError) {
      return failFromDb(
        listError,
        { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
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
          { action: "saveCampaignTypeTemplate", campaignTypeId: typeId.value },
          `Failed to remove region "${row.region_name}".`
        );
      }
    }

    revalidatePath(`/campaign-types/${typeId.value}`);
    revalidatePath("/campaign-builder");
    revalidatePath("/campaign-builder", "layout");
    if (campaignId) {
      revalidatePath(`/campaign-builder/${campaignId}`);
    }
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "saveCampaignTypeTemplate" });
  }
}

/**
 * Replace which nameplate groups Campaign Builder offers for this type.
 * Does not mutate existing campaigns, templates, or nameplate records.
 */
export async function setCampaignTypeNameplateGroups(
  campaignTypeId: string,
  groupIds: string[]
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const typeId = requireUuid(campaignTypeId, "campaign type");
    if (!typeId.ok) return { ok: false, error: typeId.error };
    const gids = requireUuidList(groupIds, "group");
    if (!gids.ok) return { ok: false, error: gids.error };

    const supabase = await createClient();
    const unique = [...new Set(gids.value)];

    const { data: typeRow, error: typeError } = await supabase
      .from("campaign_types")
      .select("id")
      .eq("id", typeId.value)
      .maybeSingle();
    if (typeError || !typeRow) {
      return { ok: false, error: "Campaign type not found." };
    }

    const { error: delError } = await supabase
      .from("campaign_type_nameplate_groups")
      .delete()
      .eq("campaign_type_id", typeId.value);
    if (delError) {
      return failFromDb(
        delError,
        { action: "setCampaignTypeNameplateGroups", campaignTypeId: typeId.value },
        "Failed to update nameplate groups for this campaign type."
      );
    }

    if (unique.length > 0) {
      const { error: insError } = await supabase
        .from("campaign_type_nameplate_groups")
        .insert(
          unique.map((group_id, index) => ({
            campaign_type_id: typeId.value,
            group_id,
            sort_order: index,
          }))
        );
      if (insError) {
        return failFromDb(
          insError,
          { action: "setCampaignTypeNameplateGroups", campaignTypeId: typeId.value },
          insError.code === "23505"
            ? "That group is already linked to this campaign type."
            : "Failed to update nameplate groups for this campaign type."
        );
      }
    }

    revalidatePath(`/campaign-types/${typeId.value}`);
    revalidatePath("/campaign-builder", "layout");
    revalidatePath("/campaign-builder/nameplates");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "setCampaignTypeNameplateGroups" });
  }
}
