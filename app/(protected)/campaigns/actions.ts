"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCampaignCascade } from "@/lib/campaign-delete";
import {
  failFromDb,
  toCaughtActionFailure,
} from "@/lib/errors/action-result";
import {
  pruneCampaignStructuresNotInDesiredSet,
  structureConfigKey,
} from "@/lib/region-structure-cleanup";
import { syncCampaignStructureChildren } from "@/lib/sync-campaign-structure";
import { deleteNameplateCascade } from "@/lib/nameplate-delete";
import { DEFAULT_VARIANT } from "@/lib/variants";
import type { Nameplate } from "@/types/database";

/** Standard Server Action result — kept local so "use server" exports stay concrete. */
export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

function revalidateNameplateLibraryPaths() {
  revalidatePath("/");
  revalidatePath("/campaign-builder", "layout");
  revalidatePath("/campaign-types", "layout");
  revalidatePath("/dashboard");
}

/**
 * Structure Builder Server Actions (Phase 4).
 *
 * These run on the server and re-verify admin authorization via `requireAdmin()`
 * — building campaign structures and managing nameplates are admin-only
 * operations. This enforces the permission model server-side (Team users cannot
 * build structures) independent of UI gating, and is the integration point for
 * the future RLS hardening pass.
 *
 * Authorization runs under the caller's Supabase session, so database RLS still
 * applies as a second layer. Generation reconciles generated tables to match
 * the Builder config:
 *   - desired (region, tactic, variant) structures are upserted
 *   - languages/nameplates/tracker items are synced per structure
 *   - obsolete structures not in the desired set are deleted (cascade)
 */

/** Hard-delete a campaign regardless of status, date range, or tracker progress. */
export async function deleteCampaign(campaignId: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();

    const { data: campaign, error: fetchError } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", campaignId)
      .single();

    if (fetchError || !campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    const result = await deleteCampaignCascade(supabase, campaignId);
    if (!result.ok) return result;

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    revalidatePath(`/campaigns/${campaignId}`);
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}

/** Remove a nameplate from the global library and all campaigns/templates. */
export async function deleteNameplate(nameplateId: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();

    const { data: nameplate, error: fetchError } = await supabase
      .from("nameplates")
      .select("id")
      .eq("id", nameplateId)
      .single();

    if (fetchError || !nameplate) {
      return { ok: false, error: "Nameplate not found." };
    }

    const result = await deleteNameplateCascade(supabase, nameplateId);
    if (!result.ok) return result;

    revalidateNameplateLibraryPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}

export type UpdateNameplateInput = {
  name: string;
  audience?: string | null;
};

/** Rename a global nameplate. References use the nameplate id, so the new name appears everywhere. */
export async function updateNameplate(
  nameplateId: string,
  input: UpdateNameplateInput
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const name = input.name.trim();
    if (!name) return { ok: false, error: "Name is required." };

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("nameplates")
      .select("id, name, audience")
      .eq("id", nameplateId)
      .single();

    if (fetchError || !existing) {
      return { ok: false, error: "Nameplate not found." };
    }

    const audience =
      input.audience === undefined
        ? existing.audience
        : input.audience?.trim() || null;

    if (existing.name === name && existing.audience === audience) {
      return { ok: true };
    }

    const { error: updateError } = await supabase
      .from("nameplates")
      .update({ name, audience })
      .eq("id", nameplateId);

    if (updateError) {
      return failFromDb(
        updateError,
        { action: "updateNameplate", meta: { nameplateId } },
        updateError.code === "23505"
          ? "A nameplate with this name already exists."
          : "Failed to update the nameplate."
      );
    }

    revalidateNameplateLibraryPaths();
    revalidatePath("/campaigns", "layout");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}

// ── Generate campaign structures + tracker items ────────────────────────────

/** One configured (region, tactic, variant) node to persist. */
export type GenerateNodeInput = {
  region: string;
  tacticId: string;
  /** Variant for this node. Omit (or pass undefined) to use "Regular". */
  variant?: string;
  languageIds: string[];
  nameplateIds: string[];
};

export type GenerateResult =
  | { ok: true; structures: number; trackerItems: number; removedStructures: number }
  | { ok: false; error: string };

export async function generateCampaignStructures(
  campaignId: string,
  nodes: GenerateNodeInput[]
): Promise<GenerateResult> {
  try {
    await requireAdmin();

    const supabase = await createClient();

    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", campaignId)
      .single();

    if (campaignError || !campaign) {
      return { ok: false, error: "Campaign not found." };
    }
    if (campaign.status === "archived") {
      return {
        ok: false,
        error: "Archived campaigns cannot be generated.",
      };
    }

    const activeNodes = nodes.filter((node) => node.nameplateIds.length > 0);

    const desiredKeys = new Set(
      activeNodes.map((node) =>
        structureConfigKey(node.region, node.tacticId, node.variant)
      )
    );

    let structureCount = 0;
    let trackerItemCount = 0;

    for (const node of activeNodes) {
      const variant = node.variant?.trim() || DEFAULT_VARIANT;

      // Upsert the structure on its unique (campaign, tactic, region, variant) key.
      const { data: structure, error: structureError } = await supabase
        .from("campaign_structures")
        .upsert(
          {
            campaign_id: campaignId,
            tactic_id: node.tacticId,
            region_name: node.region,
            variant,
          },
          {
            onConflict: "campaign_id,tactic_id,region_name,variant",
            ignoreDuplicates: false,
          }
        )
        .select("id")
        .single();

      if (structureError || !structure) {
        return {
          ok: false,
          error: `Failed to save structure for ${node.region}: ${
            structureError?.message ?? "unknown error"
          }`,
        };
      }

      const syncResult = await syncCampaignStructureChildren(
        supabase,
        structure.id,
        campaignId,
        node.languageIds,
        node.nameplateIds,
      );
      if (!syncResult.ok) {
        return {
          ok: false,
          error: `Failed to sync structure for ${node.region}: ${syncResult.error}`,
        };
      }

      structureCount++;
      trackerItemCount += node.nameplateIds.length * node.languageIds.length;
    }

    const pruneResult = await pruneCampaignStructuresNotInDesiredSet(
      supabase,
      campaignId,
      desiredKeys
    );
    if (!pruneResult.ok) {
      return { ok: false, error: pruneResult.error };
    }

    revalidatePath(`/campaigns/${campaignId}`);
    revalidatePath(`/campaigns/${campaignId}/builder`);
    revalidatePath("/campaign-builder");
    revalidatePath("/campaign-builder", "layout");
    revalidatePath(`/campaign-builder/${campaignId}`);
    revalidatePath("/dashboard");
    revalidatePath("/");

    return {
      ok: true,
      structures: structureCount,
      trackerItems: trackerItemCount,
      removedStructures: pruneResult.removedCount,
    };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}

// ── Quick-create a nameplate from inside the Structure Builder ───────────────

export type QuickCreateNameplateInput = {
  name: string;
  category: string | null;
  audience: string | null;
};

export type QuickCreateNameplateResult =
  | { ok: true; nameplate: Nameplate }
  | { ok: false; error: string };

// ── Quick-create a language from within the builder ────────────────────────

type QuickCreateLanguageInput = { code: string };
type QuickCreateLanguageResult =
  | { ok: true; language: { id: string; code: string; active: boolean; created_at: string } }
  | { ok: false; error: string };

export async function quickCreateLanguage(
  input: QuickCreateLanguageInput
): Promise<QuickCreateLanguageResult> {
  try {
    await requireAdmin();

    const code = input.code.trim().toUpperCase();
    if (!code) return { ok: false, error: "Language code is required." };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("languages")
      .insert({ code })
      .select("*")
      .single<{ id: string; code: string; active: boolean; created_at: string }>();

    if (error || !data) {
      return {
        ok: false,
        error:
          error?.code === "23505"
            ? "This language code already exists."
            : error?.message ?? "Failed to create language.",
      };
    }

    revalidateNameplateLibraryPaths();
    return { ok: true, language: data };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}

export async function quickCreateNameplate(
  input: QuickCreateNameplateInput
): Promise<QuickCreateNameplateResult> {
  try {
    await requireAdmin();

    const name = input.name.trim();
    if (!name) return { ok: false, error: "Name is required." };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("nameplates")
      .insert({
        name,
        // Global library — not scoped to a single tactic or campaign type.
        category: null,
        audience: input.audience || null,
      })
      .select("*")
      .single<Nameplate>();

    if (error || !data) {
      return {
        ok: false,
        error:
          error?.code === "23505"
            ? "A nameplate with this name already exists."
            : error?.message ?? "Failed to create nameplate.",
      };
    }

    revalidateNameplateLibraryPaths();
    return { ok: true, nameplate: data };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "campaignsAction" });
  }
}
