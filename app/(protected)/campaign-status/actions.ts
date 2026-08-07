"use server";

import { requireUser } from "@/lib/auth";
import {
  buildCampaignStatusSheet,
  buildCampaignStatusWorkbook,
  type CampaignStatusSheet,
} from "@/lib/campaign-status";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import {
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { createClient } from "@/lib/supabase/server";
import { stripAudience } from "@/lib/timeline";
import { DEFAULT_VARIANT } from "@/lib/variants";
import { requireUuid } from "@/lib/validation/primitives";
import type { CampaignStatus } from "@/types/database";

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  variant: string | null;
  tactics: { name: string } | { name: string }[] | null;
};

type ItemRow = {
  id: string;
  campaign_structure_id: string;
  status: string;
  go_live_date: string | null;
  nameplate_id: string;
  language_id: string;
};

function relationName(
  value: { name: string } | { name: string }[] | null | undefined
): string | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value.name ?? null;
}

export type LoadCampaignStatusResult =
  | { ok: true; sheet: CampaignStatusSheet }
  | { ok: false; error: string };

/**
 * Load the Campaign Status sheet model for one campaign (Tracker projection).
 */
export async function loadCampaignStatusSheet(
  campaignId: string
): Promise<LoadCampaignStatusResult> {
  try {
    await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const { data: campaign, error: campErr } = await supabase
      .from("campaigns")
      .select("id, name, campaign_type, status")
      .eq("id", id.value)
      .maybeSingle();

    if (campErr) {
      return failFromDb(
        campErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load campaign status."
      );
    }
    if (!campaign) return { ok: false, error: "Campaign not found." };

    const { data: structures, error: structErr } = await supabase
      .from("campaign_structures")
      .select("id, region_name, tactic_id, variant, tactics(name)")
      .eq("campaign_id", id.value)
      .returns<StructureRow[]>();

    if (structErr) {
      return failFromDb(
        structErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load campaign structures."
      );
    }

    const structureIds = (structures ?? []).map((s) => s.id);
    if (structureIds.length === 0) {
      return {
        ok: true,
        sheet: {
          campaignId: campaign.id,
          campaignName: campaign.name,
          campaignType: campaign.campaign_type,
          readOnly: isCampaignTrackerReadOnly(campaign.status as CampaignStatus),
          tabs: [],
        },
      };
    }

    const [
      { data: structureNameplates, error: npErr },
      { data: rawItems, error: itemErr },
      { data: typeRow },
    ] = await Promise.all([
      supabase
        .from("campaign_structure_nameplates")
        .select("campaign_structure_id, nameplate_id, created_at")
        .in("campaign_structure_id", structureIds)
        .order("created_at", { ascending: true }),
      supabase
        .from("campaign_tracker_items")
        .select(
          "id, campaign_structure_id, status, go_live_date, nameplate_id, language_id"
        )
        .eq("campaign_id", id.value)
        .in("campaign_structure_id", structureIds)
        .returns<ItemRow[]>(),
      supabase
        .from("campaign_types")
        .select("id")
        .eq("name", campaign.campaign_type)
        .maybeSingle(),
    ]);

    if (npErr) {
      return failFromDb(
        npErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load nameplates."
      );
    }
    if (itemErr) {
      return failFromDb(
        itemErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load tracker items."
      );
    }

    // Resolve names by id (same pattern as Tracker) so cells keep real itemIds
    // even when PostgREST nested embeds are unavailable.
    const nameplateIds = [
      ...new Set([
        ...(structureNameplates ?? []).map((r) => r.nameplate_id),
        ...(rawItems ?? []).map((r) => r.nameplate_id),
      ]),
    ];
    const languageIds = [
      ...new Set((rawItems ?? []).map((r) => r.language_id)),
    ];

    const nameplateNameById = new Map<string, string>();
    const languageCodeById = new Map<string, string>();

    const [npLookup, langLookup] = await Promise.all([
      nameplateIds.length > 0
        ? supabase.from("nameplates").select("id, name").in("id", nameplateIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
      languageIds.length > 0
        ? supabase.from("languages").select("id, code").in("id", languageIds)
        : Promise.resolve({ data: [] as { id: string; code: string }[], error: null }),
    ]);

    if (npLookup.error) {
      return failFromDb(
        npLookup.error,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load nameplates."
      );
    }
    if (langLookup.error) {
      return failFromDb(
        langLookup.error,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load languages."
      );
    }

    for (const np of npLookup.data ?? []) {
      nameplateNameById.set(np.id, stripAudience(np.name));
    }
    for (const lang of langLookup.data ?? []) {
      languageCodeById.set(lang.id, lang.code);
    }

    const nameplateOrderByStructure = new Map<string, string[]>();
    for (const row of structureNameplates ?? []) {
      const name = nameplateNameById.get(row.nameplate_id);
      if (!name) continue;
      if (!nameplateOrderByStructure.has(row.campaign_structure_id)) {
        nameplateOrderByStructure.set(row.campaign_structure_id, []);
      }
      const list = nameplateOrderByStructure.get(row.campaign_structure_id)!;
      if (!list.includes(name)) list.push(name);
    }

    const regionParents: Record<string, string | null> = {};
    if (typeRow?.id) {
      const { data: regions } = await supabase
        .from("campaign_type_regions")
        .select("region_name, parent_region_name")
        .eq("campaign_type_id", typeRow.id);
      for (const r of regions ?? []) {
        regionParents[r.region_name] = r.parent_region_name;
      }
    }

    const sheet = buildCampaignStatusSheet({
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignType: campaign.campaign_type,
      campaignStatus: campaign.status as CampaignStatus,
      structures: (structures ?? []).map((s) => ({
        id: s.id,
        region_name: s.region_name,
        tactic_id: s.tactic_id,
        tacticName: relationName(s.tactics) ?? s.tactic_id,
        variant: s.variant ?? DEFAULT_VARIANT,
      })),
      items: (rawItems ?? []).map((it) => ({
        id: it.id,
        campaign_structure_id: it.campaign_structure_id,
        status: (["pending", "approval_pending", "live"].includes(it.status)
          ? it.status
          : "pending") as "pending" | "approval_pending" | "live",
        go_live_date: it.go_live_date,
        nameplateName: nameplateNameById.get(it.nameplate_id) ?? "—",
        languageCode: languageCodeById.get(it.language_id) ?? "—",
      })),
      regionParents,
      nameplateOrderByStructure,
    });

    return { ok: true, sheet };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "loadCampaignStatusSheet", campaignId },
      "Failed to load campaign status."
    );
  }
}

/**
 * Cell edits are disabled on Campaign Status — change dates in Tracker.
 * Kept as a rejected stub so any stale client call fails safely.
 */
export async function updateCampaignStatusCell(
  _campaignId: string,
  _itemIds: string[],
  _date: string | null
): Promise<ActionResult> {
  return {
    ok: false,
    error: "Campaign Status is read-only. Change dates in Tracker.",
  };
}

export type ExportCampaignStatusResult =
  | {
      ok: true;
      fileBase64: string;
      fileName: string;
      mimeType: string;
    }
  | { ok: false; error: string };

/** Build and return an Excel workbook for the campaign status sheet. */
export async function exportCampaignStatusExcel(
  campaignId: string
): Promise<ExportCampaignStatusResult> {
  try {
    const loaded = await loadCampaignStatusSheet(campaignId);
    if (!loaded.ok) return loaded;

    const buffer = await buildCampaignStatusWorkbook(loaded.sheet);
    const safeName = loaded.sheet.campaignName
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .slice(0, 60);
    const fileName = `${safeName || "Campaign"}_Status.xlsx`;

    return {
      ok: true,
      fileBase64: buffer.toString("base64"),
      fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "exportCampaignStatusExcel", campaignId },
      "Failed to export Excel."
    );
  }
}
