"use server";

import { revalidatePath } from "next/cache";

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
import {
  requireGoLiveDate,
  requireTrackerItemStatus,
} from "@/lib/validation/domain";
import { requireUuid, requireUuidList } from "@/lib/validation/primitives";
import type { CampaignStatus } from "@/types/database";

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  variant: string | null;
  tactics: { name: string } | null;
};

type ItemRow = {
  id: string;
  campaign_structure_id: string;
  status: string;
  go_live_date: string | null;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
};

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
          "id, campaign_structure_id, status, go_live_date, nameplates(name), languages(code)"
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

    const nameplateIds = [
      ...new Set((structureNameplates ?? []).map((r) => r.nameplate_id)),
    ];
    const nameplateNameById = new Map<string, string>();
    if (nameplateIds.length > 0) {
      const { data: npRows, error: npNameErr } = await supabase
        .from("nameplates")
        .select("id, name")
        .in("id", nameplateIds);
      if (npNameErr) {
        return failFromDb(
          npNameErr,
          { action: "loadCampaignStatusSheet", campaignId: id.value },
          "Failed to load nameplates."
        );
      }
      for (const np of npRows ?? []) {
        nameplateNameById.set(np.id, stripAudience(np.name));
      }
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
        tacticName: s.tactics?.name ?? s.tactic_id,
        variant: s.variant ?? DEFAULT_VARIANT,
      })),
      items: (rawItems ?? []).map((it) => ({
        id: it.id,
        campaign_structure_id: it.campaign_structure_id,
        status: (["pending", "approval_pending", "live"].includes(it.status)
          ? it.status
          : "pending") as "pending" | "approval_pending" | "live",
        go_live_date: it.go_live_date,
        nameplateName: it.nameplates?.name ?? "—",
        languageCode: it.languages?.code ?? "—",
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
 * Set or clear a Campaign Status cell date.
 * - date provided → status=live + go_live_date
 * - date null → status=pending + clear go_live_date
 */
export async function updateCampaignStatusCell(
  campaignId: string,
  itemIds: string[],
  date: string | null
): Promise<ActionResult> {
  try {
    await requireUser();

    const campaignIdResult = requireUuid(campaignId, "campaign");
    if (!campaignIdResult.ok) {
      return { ok: false, error: campaignIdResult.error };
    }

    const ids = requireUuidList(itemIds, "tracker item");
    if (!ids.ok) return { ok: false, error: ids.error };
    if (ids.value.length === 0) {
      return { ok: false, error: "No items selected." };
    }
    if (ids.value.length > 500) {
      return { ok: false, error: "Too many items selected." };
    }

    let goLiveDate: string | null = null;
    if (date !== null) {
      const dateResult = requireGoLiveDate(date);
      if (!dateResult.ok) return { ok: false, error: dateResult.error };
      goLiveDate = dateResult.value;
    }

    const nextStatus = requireTrackerItemStatus(goLiveDate ? "live" : "pending");
    if (!nextStatus.ok) return { ok: false, error: nextStatus.error };

    const supabase = await createClient();
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .select("id, status")
      .eq("id", campaignIdResult.value)
      .maybeSingle();

    if (campaignError || !campaign) {
      return { ok: false, error: "Campaign not found." };
    }
    if (isCampaignTrackerReadOnly(campaign.status)) {
      return { ok: false, error: "Archived campaigns are read-only." };
    }

    const { data: owned, error: ownedError } = await supabase
      .from("campaign_tracker_items")
      .select("id")
      .eq("campaign_id", campaignIdResult.value)
      .in("id", ids.value);

    if (ownedError) {
      return failFromDb(
        ownedError,
        {
          action: "updateCampaignStatusCell",
          campaignId: campaignIdResult.value,
        },
        "Failed to verify tracker items."
      );
    }
    if ((owned ?? []).length !== ids.value.length) {
      return {
        ok: false,
        error: "One or more items do not belong to this campaign.",
      };
    }

    const { error } = await supabase
      .from("campaign_tracker_items")
      .update({
        status: nextStatus.value,
        go_live_date: goLiveDate,
      })
      .eq("campaign_id", campaignIdResult.value)
      .in("id", ids.value);

    if (error) {
      return failFromDb(
        error,
        {
          action: "updateCampaignStatusCell",
          campaignId: campaignIdResult.value,
        },
        "Failed to update campaign status cell."
      );
    }

    revalidatePath("/campaign-status");
    revalidatePath(`/campaigns/${campaignIdResult.value}`);
    revalidatePath(`/campaigns/${campaignIdResult.value}/tracker`);
    revalidatePath("/dashboard");
    revalidatePath("/timeline");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, {
      action: "updateCampaignStatusCell",
      campaignId,
    });
  }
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
