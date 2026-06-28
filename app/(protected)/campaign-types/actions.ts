"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { AuthorizationError, requireAdmin } from "@/lib/auth";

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
 * Delete a campaign type. Blocked when any campaign still references it (by
 * name), to avoid orphaning existing campaigns — the admin should deactivate
 * it instead. Region/sub-region/language template rows are removed via the
 * ON DELETE CASCADE foreign keys.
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

    const { count, error: countError } = await supabase
      .from("campaigns")
      .select("id", { count: "exact", head: true })
      .eq("campaign_type", existing.name);

    if (countError) {
      return { ok: false, error: countError.message };
    }

    if ((count ?? 0) > 0) {
      return {
        ok: false,
        error: `Cannot delete "${existing.name}" — ${count} campaign${
          count === 1 ? "" : "s"
        } still use it. Deactivate it instead.`,
      };
    }

    const { error: deleteError } = await supabase
      .from("campaign_types")
      .delete()
      .eq("id", id);

    if (deleteError) return { ok: false, error: deleteError.message };

    revalidatePath("/campaign-builder");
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
  languageIds: string[];
  /** tacticId → nameplate IDs to assign as defaults for this region+tactic. */
  tacticNameplates: { tacticId: string; nameplateIds: string[] }[];
};

/**
 * Persist a campaign type's template (regions + their default languages).
 *
 * The database is the source of truth for templates, so this writes directly to
 * `campaign_type_regions` / `campaign_type_region_languages`. Regions are
 * upserted by (campaign_type_id, region_name); each region's default languages
 * are replaced. Admin authorization is re-verified on the server.
 *
 * Note: this does not delete regions omitted from the payload (the builder UI
 * has no region-removal action yet); region deletion will be added with the
 * Phase 4 Structure Builder work.
 */
export async function saveCampaignTypeTemplate(
  campaignTypeId: string,
  regions: TemplateRegionInput[]
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();

    for (const region of regions) {
      const name = region.region_name.trim().toUpperCase();
      if (!name) continue;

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

      const { error: deleteLangError } = await supabase
        .from("campaign_type_region_languages")
        .delete()
        .eq("campaign_type_region_id", regionRow.id);

      if (deleteLangError) {
        return {
          ok: false,
          error: `Failed to update languages for "${name}": ${deleteLangError.message}`,
        };
      }

      if (region.languageIds.length > 0) {
        const { error: insertLangError } = await supabase
          .from("campaign_type_region_languages")
          .insert(
            region.languageIds.map((language_id) => ({
              campaign_type_region_id: regionRow.id,
              language_id,
            }))
          );

        if (insertLangError) {
          return {
            ok: false,
            error: `Failed to set languages for "${name}": ${insertLangError.message}`,
          };
        }
      }

      // Tactic-nameplate defaults: replace per (region, tactic).
      for (const { tacticId, nameplateIds } of region.tacticNameplates) {
        const { error: delNpError } = await supabase
          .from("campaign_type_region_tactic_nameplates")
          .delete()
          .eq("campaign_type_region_id", regionRow.id)
          .eq("tactic_id", tacticId);

        if (delNpError) {
          return {
            ok: false,
            error: `Failed to update nameplates for "${name}": ${delNpError.message}`,
          };
        }

        if (nameplateIds.length > 0) {
          const { error: insNpError } = await supabase
            .from("campaign_type_region_tactic_nameplates")
            .insert(
              nameplateIds.map((nameplate_id) => ({
                campaign_type_region_id: regionRow.id,
                tactic_id: tacticId,
                nameplate_id,
              }))
            );

          if (insNpError) {
            return {
              ok: false,
              error: `Failed to save nameplates for "${name}": ${insNpError.message}`,
            };
          }
        }
      }
    }

    revalidatePath(`/campaign-types/${campaignTypeId}`);
    revalidatePath("/campaign-builder");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error);
  }
}
