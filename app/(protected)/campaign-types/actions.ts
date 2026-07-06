"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { AuthorizationError, requireAdmin } from "@/lib/auth";
import { deleteCampaignCascade } from "@/lib/campaign-delete";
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

export type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string };

/** Campaign type names are normalized to trimmed UPPERCASE (e.g. "ITTT"). */
function normalizeTypeName(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Maps thrown errors to a safe, user-facing message. */
function toErrorResult(error: unknown): ActionResult {
  if (error instanceof AuthorizationError) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: "Something went wrong. Please try again." };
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
      return {
        ok: false,
        error:
          error.code === "23505"
            ? `"${clean}" already exists.`
            : error.message,
      };
    }

    revalidatePath("/campaign-builder");
    return { ok: true, id: data.id };
  } catch (error) {
    return toErrorResult(error);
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
      return {
        ok: false,
        error:
          updateError.code === "23505"
            ? `"${clean}" already exists.`
            : updateError.message,
      };
    }

    // Keep existing campaigns pointing at the renamed type.
    const { error: campaignSyncError } = await supabase
      .from("campaigns")
      .update({ campaign_type: clean })
      .eq("campaign_type", oldName);

    if (campaignSyncError) {
      return {
        ok: false,
        error: `Type renamed, but updating existing campaigns failed: ${campaignSyncError.message}`,
      };
    }

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true, id };
  } catch (error) {
    return toErrorResult(error);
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

    if (error) return { ok: false, error: error.message };

    revalidatePath("/campaign-builder");
    return { ok: true, id };
  } catch (error) {
    return toErrorResult(error);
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
      return { ok: false, error: campaignsError.message };
    }

    for (const campaign of campaigns ?? []) {
      const result = await deleteCampaignCascade(supabase, campaign.id);
      if (!result.ok) return result;
    }

    const { error: deleteError } = await supabase
      .from("campaign_types")
      .delete()
      .eq("id", id);

    if (deleteError) return { ok: false, error: deleteError.message };

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error);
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
        return {
          ok: false,
          error: `Failed to save region "${name}": ${
            regionError?.message ?? "unknown error"
          }`,
        };
      }

      // Clear legacy region-wide languages (superseded by tactic-specific rows).
      const { error: deleteLegacyLangError } = await supabase
        .from("campaign_type_region_languages")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (deleteLegacyLangError) {
        return {
          ok: false,
          error: `Failed to update languages for "${name}": ${deleteLegacyLangError.message}`,
        };
      }

      // Tactic-language defaults: replace the full set for this region so stale
      // tactic/variant rows (e.g. removed languages) do not survive a save.
      const { error: clearLangError } = await supabase
        .from("campaign_type_region_tactic_languages")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (clearLangError) {
        return {
          ok: false,
          error: `Failed to update languages for "${name}": ${clearLangError.message}`,
        };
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
          return {
            ok: false,
            error: `Failed to set languages for "${name}": ${insLangError.message}`,
          };
        }
      }

      // Tactic-nameplate defaults: replace the full set for this region.
      const { error: clearNpError } = await supabase
        .from("campaign_type_region_tactic_nameplates")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (clearNpError) {
        return {
          ok: false,
          error: `Failed to update nameplates for "${name}": ${clearNpError.message}`,
        };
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
          return {
            ok: false,
            error: `Failed to save nameplates for "${name}": ${insNpError.message}`,
          };
        }
      }
    }

    const { data: existingRegions, error: listError } = await supabase
      .from("campaign_type_regions")
      .select("id, region_name, parent_region_name")
      .eq("campaign_type_id", campaignTypeId);

    if (listError) {
      return { ok: false, error: listError.message };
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
        return {
          ok: false,
          error: `Failed to remove region "${row.region_name}": ${deleteRegionError.message}`,
        };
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
    return toErrorResult(error);
  }
}
