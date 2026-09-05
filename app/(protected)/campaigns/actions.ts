"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth";
import { deleteCampaignCascade } from "@/lib/campaign-delete";
import { seedEmptyCampaignTypeTemplateFromSource } from "@/lib/copy-campaign-type-template";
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
import {
  optionalShortText,
  requireCampaignTypeName,
  requireEntityName,
  requireLanguageCode,
  requireRegionNameList,
  validateGenerateNode,
} from "@/lib/validation/domain";
import {
  optionalDateKey,
  requireBoolean,
  requireDateRange,
  requireUuid,
  requireUuidList,
} from "@/lib/validation/primitives";
import { loadCampaignReportingStream } from "@/lib/campaign-reporting-streams";
import type { Campaign, Nameplate } from "@/types/database";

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
 * Structure Builder Server Actions.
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

export type CreateCampaignInput = {
  name: string;
  campaignType: string;
  startDate?: string | null;
  endDate?: string | null;
  copyFromCampaignId?: string | null;
};

export type CreateCampaignResult =
  | { ok: true; campaign: Campaign }
  | { ok: false; error: string };

/** Create a campaign (and optionally copy structures from another campaign). */
export async function createCampaign(
  input: CreateCampaignInput
): Promise<CreateCampaignResult> {
  try {
    await requireAdmin();

    const name = requireEntityName(input?.name, "Campaign name");
    if (!name.ok) return { ok: false, error: name.error };

    const campaignType = requireCampaignTypeName(input?.campaignType);
    if (!campaignType.ok) return { ok: false, error: campaignType.error };

    const start = optionalDateKey(input?.startDate ?? null, "Start date");
    if (!start.ok) return { ok: false, error: start.error };
    const end = optionalDateKey(input?.endDate ?? null, "End date");
    if (!end.ok) return { ok: false, error: end.error };
    const range = requireDateRange(start.value, end.value);
    if (!range.ok) return { ok: false, error: range.error };

    let copyFromId: string | null = null;
    if (input?.copyFromCampaignId) {
      const copied = requireUuid(input.copyFromCampaignId, "source campaign");
      if (!copied.ok) return { ok: false, error: copied.error };
      copyFromId = copied.value;
    }

    const supabase = await createClient();

    const { data: typeRow, error: typeError } = await supabase
      .from("campaign_types")
      .select("id, name")
      .eq("name", campaignType.value)
      .maybeSingle();

    if (typeError) {
      return failFromDb(
        typeError,
        { action: "createCampaign" },
        "Failed to verify campaign type."
      );
    }
    if (!typeRow) {
      return { ok: false, error: "Campaign type not found." };
    }

    if (copyFromId) {
      const { data: source, error: sourceError } = await supabase
        .from("campaigns")
        .select("id")
        .eq("id", copyFromId)
        .maybeSingle();
      if (sourceError || !source) {
        return { ok: false, error: "Source campaign not found." };
      }
    }

    const { data: newCampaign, error: insertError } = await supabase
      .from("campaigns")
      .insert({
        name: name.value,
        campaign_type: campaignType.value,
        start_date: range.value.startDate,
        end_date: range.value.endDate,
        status: "active",
        copied_from_campaign_id: copyFromId,
      })
      .select()
      .single<Campaign>();

    if (insertError || !newCampaign) {
      return failFromDb(
        insertError,
        { action: "createCampaign" },
        insertError?.code === "23505"
          ? "A campaign with this name already exists."
          : "Failed to create the campaign."
      );
    }

    if (copyFromId) {
      const { data: sourceStructures, error: srcStructError } = await supabase
        .from("campaign_structures")
        .select("*")
        .eq("campaign_id", copyFromId);

      if (srcStructError) {
        return failFromDb(
          srcStructError,
          { action: "createCampaign", campaignId: newCampaign.id },
          "Failed to load source structures."
        );
      }

      if (sourceStructures && sourceStructures.length > 0) {
        const { data: newStructures, error: structureError } = await supabase
          .from("campaign_structures")
          .insert(
            sourceStructures.map((s) => ({
              campaign_id: newCampaign.id,
              tactic_id: s.tactic_id,
              region_name: s.region_name,
              variant: s.variant?.trim() || DEFAULT_VARIANT,
            }))
          )
          .select();

        if (structureError || !newStructures) {
          return failFromDb(
            structureError,
            { action: "createCampaign", campaignId: newCampaign.id },
            "Structure copy failed. Please try again."
          );
        }

        const idMapping = new Map<string, string>();
        const newByKey = new Map(
          newStructures.map((n) => [
            structureConfigKey(n.region_name, n.tactic_id, n.variant),
            n.id,
          ])
        );
        for (const src of sourceStructures) {
          const newId = newByKey.get(
            structureConfigKey(src.region_name, src.tactic_id, src.variant)
          );
          if (newId) idMapping.set(src.id, newId);
        }

        const sourceIds = sourceStructures.map((s) => s.id);
        const [{ data: sourceLangs }, { data: sourceNps }] = await Promise.all([
          supabase
            .from("campaign_structure_languages")
            .select("*")
            .in("campaign_structure_id", sourceIds),
          supabase
            .from("campaign_structure_nameplates")
            .select("*")
            .in("campaign_structure_id", sourceIds),
        ]);

        const newLangRows = (sourceLangs ?? []).flatMap((sl) => {
          const newId = idMapping.get(sl.campaign_structure_id);
          return newId
            ? [{ campaign_structure_id: newId, language_id: sl.language_id }]
            : [];
        });

        if (newLangRows.length > 0) {
          const { error: langError } = await supabase
            .from("campaign_structure_languages")
            .insert(newLangRows);
          if (langError) {
            return failFromDb(
              langError,
              { action: "createCampaign", campaignId: newCampaign.id },
              "Language copy failed. Please try again."
            );
          }
        }

        const newNpRows = (sourceNps ?? []).flatMap((sn) => {
          const newId = idMapping.get(sn.campaign_structure_id);
          return newId
            ? [{ campaign_structure_id: newId, nameplate_id: sn.nameplate_id }]
            : [];
        });

        if (newNpRows.length > 0) {
          const { error: npError } = await supabase
            .from("campaign_structure_nameplates")
            .insert(newNpRows);
          if (npError) {
            return failFromDb(
              npError,
              { action: "createCampaign", campaignId: newCampaign.id },
              "Nameplate copy failed. Please try again."
            );
          }
        }

        const trackerRows: {
          campaign_structure_id: string;
          campaign_id: string;
          nameplate_id: string;
          language_id: string;
          status: "pending";
        }[] = [];

        for (const npRow of newNpRows) {
          const langsForStructure = newLangRows.filter(
            (lr) => lr.campaign_structure_id === npRow.campaign_structure_id
          );
          for (const lr of langsForStructure) {
            trackerRows.push({
              campaign_structure_id: npRow.campaign_structure_id,
              campaign_id: newCampaign.id,
              nameplate_id: npRow.nameplate_id,
              language_id: lr.language_id,
              status: "pending",
            });
          }
        }

        if (trackerRows.length > 0) {
          const { error: trackerError } = await supabase
            .from("campaign_tracker_items")
            .insert(trackerRows);
          if (trackerError) {
            return failFromDb(
              trackerError,
              { action: "createCampaign", campaignId: newCampaign.id },
              "Tracker initialization failed. Please try again."
            );
          }
        }
      }

      const templateSeed = await seedEmptyCampaignTypeTemplateFromSource(
        supabase,
        copyFromId,
        campaignType.value
      );
      if (!templateSeed.ok) {
        return {
          ok: false,
          error: `Template copy failed: ${templateSeed.error}`,
        };
      }
    }

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    return { ok: true, campaign: newCampaign };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "createCampaign" });
  }
}

/** Hard-delete a campaign regardless of status, date range, or tracker progress. */
export async function deleteCampaign(campaignId: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();

    const { data: campaign, error: fetchError } = await supabase
      .from("campaigns")
      .select("id")
      .eq("id", id.value)
      .single();

    if (fetchError || !campaign) {
      return { ok: false, error: "Campaign not found." };
    }

    const result = await deleteCampaignCascade(supabase, id.value);
    if (!result.ok) return result;

    revalidatePath("/campaign-builder");
    revalidatePath("/dashboard");
    revalidatePath("/");
    revalidatePath(`/campaigns/${id.value}`);
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "deleteCampaign" });
  }
}

/** Remove a nameplate from the global library and all campaigns/templates. */
export async function deleteNameplate(nameplateId: string): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(nameplateId, "nameplate");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();

    const { data: nameplate, error: fetchError } = await supabase
      .from("nameplates")
      .select("id")
      .eq("id", id.value)
      .single();

    if (fetchError || !nameplate) {
      return { ok: false, error: "Nameplate not found." };
    }

    const result = await deleteNameplateCascade(supabase, id.value);
    if (!result.ok) return result;

    revalidateNameplateLibraryPaths();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "deleteNameplate" });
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

    const id = requireUuid(nameplateId, "nameplate");
    if (!id.ok) return { ok: false, error: id.error };

    const name = requireEntityName(input?.name, "Name");
    if (!name.ok) return { ok: false, error: name.error };

    const audience =
      input.audience === undefined
        ? undefined
        : optionalShortText(input.audience, "Audience");
    if (audience && !audience.ok) return { ok: false, error: audience.error };

    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("nameplates")
      .select("id, name, audience")
      .eq("id", id.value)
      .single();

    if (fetchError || !existing) {
      return { ok: false, error: "Nameplate not found." };
    }

    const nextAudience =
      audience === undefined ? existing.audience : audience.value;

    if (existing.name === name.value && existing.audience === nextAudience) {
      return { ok: true };
    }

    const { error: updateError } = await supabase
      .from("nameplates")
      .update({ name: name.value, audience: nextAudience })
      .eq("id", id.value);

    if (updateError) {
      return failFromDb(
        updateError,
        { action: "updateNameplate", meta: { nameplateId: id.value } },
        updateError.code === "23505"
          ? "A nameplate with this name already exists."
          : "Failed to update the nameplate."
      );
    }

    revalidateNameplateLibraryPaths();
    revalidatePath("/campaigns", "layout");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "updateNameplate" });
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

    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (!Array.isArray(nodes)) {
      return { ok: false, error: "Invalid structure configuration." };
    }
    if (nodes.length > 2000) {
      return { ok: false, error: "Too many structure nodes in one generate." };
    }

    const validatedNodes = [];
    for (const raw of nodes) {
      const node = validateGenerateNode(raw);
      if (!node.ok) return { ok: false, error: node.error };
      validatedNodes.push(node.value);
    }

    const supabase = await createClient();

    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", id.value)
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

    const activeNodes = validatedNodes.filter((node) => node.nameplateIds.length > 0);

    const desiredKeys = new Set(
      activeNodes.map((node) =>
        structureConfigKey(node.region, node.tacticId, node.variant)
      )
    );

    let structureCount = 0;
    let trackerItemCount = 0;

    for (const node of activeNodes) {
      const variant = node.variant.trim() || DEFAULT_VARIANT;

      const { data: structure, error: structureError } = await supabase
        .from("campaign_structures")
        .upsert(
          {
            campaign_id: id.value,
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
        return failFromDb(
          structureError,
          {
            action: "generateCampaignStructures",
            campaignId: id.value,
            meta: { region: node.region },
          },
          `Failed to save structure for ${node.region}.`
        );
      }

      const syncResult = await syncCampaignStructureChildren(
        supabase,
        structure.id,
        id.value,
        node.languageIds,
        node.nameplateIds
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
      id.value,
      desiredKeys
    );
    if (!pruneResult.ok) {
      return { ok: false, error: pruneResult.error };
    }

    revalidatePath(`/campaigns/${id.value}`);
    revalidatePath(`/campaigns/${id.value}/builder`);
    revalidatePath("/campaign-builder");
    revalidatePath("/campaign-builder", "layout");
    revalidatePath(`/campaign-builder/${id.value}`);
    revalidatePath("/dashboard");
    revalidatePath("/");

    return {
      ok: true,
      structures: structureCount,
      trackerItems: trackerItemCount,
      removedStructures: pruneResult.removedCount,
    };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "generateCampaignStructures" });
  }
}

// ── Quick-create a nameplate from inside the Structure Builder ───────────────

export type QuickCreateNameplateInput = {
  name: string;
  category: string | null;
  audience: string | null;
  /** Optional group memberships created with the nameplate (not duplicate rows). */
  groupIds?: string[];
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

    const code = requireLanguageCode(input?.code);
    if (!code.ok) return { ok: false, error: code.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("languages")
      .insert({ code: code.value })
      .select("*")
      .single<{ id: string; code: string; active: boolean; created_at: string }>();

    if (error || !data) {
      return failFromDb(
        error,
        { action: "quickCreateLanguage" },
        error?.code === "23505"
          ? "This language code already exists."
          : "Failed to create language."
      );
    }

    revalidateNameplateLibraryPaths();
    return { ok: true, language: data };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "quickCreateLanguage" });
  }
}

export async function quickCreateNameplate(
  input: QuickCreateNameplateInput
): Promise<QuickCreateNameplateResult> {
  try {
    await requireAdmin();

    const name = requireEntityName(input?.name, "Name");
    if (!name.ok) return { ok: false, error: name.error };

    const audience = optionalShortText(input?.audience, "Audience");
    if (!audience.ok) return { ok: false, error: audience.error };

    const groupIds = requireUuidList(input?.groupIds ?? [], "group");
    if (!groupIds.ok) return { ok: false, error: groupIds.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("nameplates")
      .insert({
        name: name.value,
        // Global library — not scoped to a single tactic or campaign type.
        category: null,
        audience: audience.value,
      })
      .select("*")
      .single<Nameplate>();

    if (error || !data) {
      return failFromDb(
        error,
        { action: "quickCreateNameplate" },
        error?.code === "23505"
          ? "A nameplate with this name already exists."
          : "Failed to create nameplate."
      );
    }

    const uniqueGroupIds = [...new Set(groupIds.value)];
    if (uniqueGroupIds.length > 0) {
      const { error: memberError } = await supabase
        .from("nameplate_group_members")
        .insert(
          uniqueGroupIds.map((group_id) => ({
            group_id,
            nameplate_id: data.id,
          }))
        );
      if (memberError) {
        return failFromDb(
          memberError,
          { action: "quickCreateNameplate", meta: { nameplateId: data.id } },
          "Nameplate created, but group assignment failed. Assign it from Nameplates."
        );
      }
    }

    revalidateNameplateLibraryPaths();
    return { ok: true, nameplate: data };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "quickCreateNameplate" });
  }
}

export type SaveReportingStreamInput = {
  campaignId: string;
  enabled: boolean;
  name: string;
  languageIds: string[];
  regionNames: string[];
  tacticIds: string[];
  nameplateIds: string[];
};

/** Save festive/cultural Timeline reporting config. Does not touch Tracker. */
export async function saveCampaignReportingStream(
  input: SaveReportingStreamInput
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const campaignId = requireUuid(input?.campaignId, "campaign");
    if (!campaignId.ok) return { ok: false, error: campaignId.error };

    const enabled = requireBoolean(input?.enabled, "Festive / Cultural Ads");
    if (!enabled.ok) return { ok: false, error: enabled.error };

    const languageIds = requireUuidList(input?.languageIds ?? [], "language");
    if (!languageIds.ok) return { ok: false, error: languageIds.error };

    const regionNames = requireRegionNameList(input?.regionNames ?? []);
    if (!regionNames.ok) return { ok: false, error: regionNames.error };

    const tacticIds = requireUuidList(input?.tacticIds ?? [], "tactic");
    if (!tacticIds.ok) return { ok: false, error: tacticIds.error };

    const nameplateIds = requireUuidList(input?.nameplateIds ?? [], "nameplate");
    if (!nameplateIds.ok) return { ok: false, error: nameplateIds.error };

    let nameValue = "";
    if (enabled.value) {
      const name = requireEntityName(input?.name, "Festive / Cultural name");
      if (!name.ok) return { ok: false, error: name.error };
      nameValue = name.value;
      if (languageIds.value.length === 0) {
        return {
          ok: false,
          error: "Select at least one language for Festive / Cultural Ads.",
        };
      }
    } else {
      const trimmed =
        typeof input?.name === "string" ? input.name.trim() : "";
      if (trimmed) {
        const name = requireEntityName(trimmed, "Festive / Cultural name");
        if (!name.ok) return { ok: false, error: name.error };
        nameValue = name.value;
      }
    }

    const supabase = await createClient();
    const existing = await loadCampaignReportingStream(
      supabase,
      campaignId.value
    );

    if (!enabled.value && !existing.id && !nameValue) {
      return { ok: true };
    }

    const persistedName = nameValue || existing.name;
    if (!persistedName) {
      return { ok: false, error: "Festive / Cultural name is required." };
    }

    let streamId = existing.id;
    if (streamId) {
      const { error } = await supabase
        .from("campaign_reporting_streams")
        .update({
          name: persistedName,
          enabled: enabled.value,
        })
        .eq("id", streamId);
      if (error) {
        return failFromDb(
          error,
          { action: "saveCampaignReportingStream" },
          "Failed to save Festive / Cultural Ads."
        );
      }
    } else {
      const { data, error } = await supabase
        .from("campaign_reporting_streams")
        .insert({
          campaign_id: campaignId.value,
          name: persistedName,
          enabled: enabled.value,
          sort_order: 0,
        })
        .select("id")
        .single();
      if (error || !data) {
        return failFromDb(
          error,
          { action: "saveCampaignReportingStream" },
          "Failed to save Festive / Cultural Ads."
        );
      }
      streamId = data.id;
    }

    const streamKey = streamId!;
    const saveFail = "Failed to save Festive / Cultural Ads.";

    const { error: delLang } = await supabase
      .from("campaign_reporting_stream_languages")
      .delete()
      .eq("stream_id", streamKey);
    if (delLang) {
      return failFromDb(delLang, { action: "saveCampaignReportingStream" }, saveFail);
    }
    if (languageIds.value.length > 0) {
      const { error } = await supabase
        .from("campaign_reporting_stream_languages")
        .insert(
          languageIds.value.map((language_id) => ({
            stream_id: streamKey,
            language_id,
          }))
        );
      if (error) {
        return failFromDb(error, { action: "saveCampaignReportingStream" }, saveFail);
      }
    }

    const { error: delReg } = await supabase
      .from("campaign_reporting_stream_regions")
      .delete()
      .eq("stream_id", streamKey);
    if (delReg) {
      return failFromDb(delReg, { action: "saveCampaignReportingStream" }, saveFail);
    }
    if (regionNames.value.length > 0) {
      const { error } = await supabase
        .from("campaign_reporting_stream_regions")
        .insert(
          regionNames.value.map((region_name) => ({
            stream_id: streamKey,
            region_name,
          }))
        );
      if (error) {
        return failFromDb(error, { action: "saveCampaignReportingStream" }, saveFail);
      }
    }

    const { error: delTac } = await supabase
      .from("campaign_reporting_stream_tactics")
      .delete()
      .eq("stream_id", streamKey);
    if (delTac) {
      return failFromDb(delTac, { action: "saveCampaignReportingStream" }, saveFail);
    }
    if (tacticIds.value.length > 0) {
      const { error } = await supabase
        .from("campaign_reporting_stream_tactics")
        .insert(
          tacticIds.value.map((tactic_id) => ({
            stream_id: streamKey,
            tactic_id,
          }))
        );
      if (error) {
        return failFromDb(error, { action: "saveCampaignReportingStream" }, saveFail);
      }
    }

    const { error: delNp } = await supabase
      .from("campaign_reporting_stream_nameplates")
      .delete()
      .eq("stream_id", streamKey);
    if (delNp) {
      return failFromDb(delNp, { action: "saveCampaignReportingStream" }, saveFail);
    }
    if (nameplateIds.value.length > 0) {
      const { error } = await supabase
        .from("campaign_reporting_stream_nameplates")
        .insert(
          nameplateIds.value.map((nameplate_id) => ({
            stream_id: streamKey,
            nameplate_id,
          }))
        );
      if (error) {
        return failFromDb(error, { action: "saveCampaignReportingStream" }, saveFail);
      }
    }

    revalidatePath(`/campaign-builder/${campaignId.value}`);
    revalidatePath("/timeline");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "saveCampaignReportingStream" });
  }
}
