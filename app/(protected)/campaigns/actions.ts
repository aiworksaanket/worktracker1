"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { AuthorizationError, requireAdmin } from "@/lib/auth";
import type { Nameplate } from "@/types/database";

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
 * applies as a second layer. Because the structure/tracker tables currently
 * have INSERT/UPDATE policies but no DELETE policy, generation is written to be
 * idempotent and additive (it never depends on a DELETE succeeding):
 *   - structures are upserted on their unique key
 *   - languages/nameplates insert only the rows that are missing
 *   - tracker items are upserted on uniq_campaign_tracker_item_v2
 *     (campaign_structure_id, nameplate_id, language_id) with ignoreDuplicates
 * Once the DELETE policies are added in the RLS pass, replace-semantics
 * (removing de-selected items) can be layered on without changing callers.
 */

function toErrorMessage(error: unknown): string {
  if (error instanceof AuthorizationError) return error.message;
  return "Something went wrong. Please try again.";
}

// ── Generate campaign structures + tracker items ────────────────────────────

/** One configured (region, tactic) node to persist. */
export type GenerateNodeInput = {
  region: string;
  tacticId: string;
  languageIds: string[];
  nameplateIds: string[];
};

export type GenerateResult =
  | { ok: true; structures: number; trackerItems: number }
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
    if (campaign.status !== "active") {
      return {
        ok: false,
        error: "Only active campaigns can be generated.",
      };
    }

    let structureCount = 0;
    let trackerItemCount = 0;

    for (const node of nodes) {
      if (node.nameplateIds.length === 0) continue;

      // 1. Upsert the structure on its unique (campaign, tactic, region) key.
      const { data: structure, error: structureError } = await supabase
        .from("campaign_structures")
        .upsert(
          {
            campaign_id: campaignId,
            tactic_id: node.tacticId,
            region_name: node.region,
          },
          {
            onConflict: "campaign_id,tactic_id,region_name",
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

      const structureId = structure.id;
      structureCount++;

      // 2. Languages — additive: insert only the ones not already present.
      //    (DELETE has no RLS policy yet, so we never rely on removing rows.)
      const { data: existingLangs } = await supabase
        .from("campaign_structure_languages")
        .select("language_id")
        .eq("campaign_structure_id", structureId)
        .returns<{ language_id: string }[]>();

      const haveLangs = new Set((existingLangs ?? []).map((r) => r.language_id));
      const langsToInsert = node.languageIds.filter((id) => !haveLangs.has(id));

      if (langsToInsert.length > 0) {
        const { error: langError } = await supabase
          .from("campaign_structure_languages")
          .insert(
            langsToInsert.map((language_id) => ({
              campaign_structure_id: structureId,
              language_id,
            }))
          );
        if (langError) {
          return {
            ok: false,
            error: `Failed to save languages for ${node.region}: ${langError.message}`,
          };
        }
      }

      // 3. Nameplates — additive, same approach.
      const { data: existingNps } = await supabase
        .from("campaign_structure_nameplates")
        .select("nameplate_id")
        .eq("campaign_structure_id", structureId)
        .returns<{ nameplate_id: string }[]>();

      const haveNps = new Set((existingNps ?? []).map((r) => r.nameplate_id));
      const npsToInsert = node.nameplateIds.filter((id) => !haveNps.has(id));

      if (npsToInsert.length > 0) {
        const { error: npError } = await supabase
          .from("campaign_structure_nameplates")
          .insert(
            npsToInsert.map((nameplate_id) => ({
              campaign_structure_id: structureId,
              nameplate_id,
            }))
          );
        if (npError) {
          return {
            ok: false,
            error: `Failed to save nameplates for ${node.region}: ${npError.message}`,
          };
        }
      }

      // 4. Tracker items — one per (nameplate × language), upserted on the
      //    live unique index so re-running generation is idempotent and
      //    preserves any existing status (ignoreDuplicates).
      const trackerRows = node.nameplateIds.flatMap((nameplateId) =>
        node.languageIds.map((languageId) => ({
          campaign_structure_id: structureId,
          campaign_id: campaignId,
          nameplate_id: nameplateId,
          language_id: languageId,
          status: "pending" as const,
        }))
      );

      if (trackerRows.length > 0) {
        const { error: trackerError } = await supabase
          .from("campaign_tracker_items")
          .upsert(trackerRows, {
            onConflict: "campaign_structure_id,nameplate_id,language_id",
            ignoreDuplicates: true,
          });
        if (trackerError) {
          return {
            ok: false,
            error: `Failed to generate tracker items for ${node.region}: ${trackerError.message}`,
          };
        }
        trackerItemCount += trackerRows.length;
      }
    }

    if (structureCount === 0) {
      return {
        ok: false,
        error: "Configure at least one tactic with nameplates before generating.",
      };
    }

    revalidatePath(`/campaigns/${campaignId}`);
    revalidatePath(`/campaigns/${campaignId}/builder`);
    revalidatePath("/dashboard");
    revalidatePath("/");

    return {
      ok: true,
      structures: structureCount,
      trackerItems: trackerItemCount,
    };
  } catch (error) {
    return { ok: false, error: toErrorMessage(error) };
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

    revalidatePath("/");
    return { ok: true, language: data };
  } catch (error) {
    return { ok: false, error: toErrorMessage(error) };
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
        category: input.category || null,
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

    revalidatePath("/");
    return { ok: true, nameplate: data };
  } catch (error) {
    return { ok: false, error: toErrorMessage(error) };
  }
}
