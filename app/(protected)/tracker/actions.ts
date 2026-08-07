"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin, requireUser } from "@/lib/auth";
import {
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import { campaignTodayKey } from "@/lib/go-live-date";
import { createClient } from "@/lib/supabase/server";
import {
  requireCampaignStatus,
  requireGoLiveDate,
  requireTrackerItemStatus,
  type TrackerItemStatus,
} from "@/lib/validation/domain";
import { requireUuid, requireUuidList } from "@/lib/validation/primitives";
import type { CampaignStatus } from "@/types/database";

export type TrackerStatusUpdate = {
  id: string;
  status: string;
};

/**
 * Persist Tracker status changes with server-side validation.
 * Applies the same go-live date rules as the Tracker UI:
 * live ← set today's campaign date; leave live → clear go_live_date.
 * Does not invent new transition rules beyond allowed status enums.
 */
export async function updateTrackerItemStatuses(
  campaignId: string,
  updates: TrackerStatusUpdate[]
): Promise<ActionResult> {
  try {
    await requireUser();

    const campaignIdResult = requireUuid(campaignId, "campaign");
    if (!campaignIdResult.ok) return { ok: false, error: campaignIdResult.error };

    if (!Array.isArray(updates) || updates.length === 0) {
      return { ok: false, error: "No changes to save." };
    }
    if (updates.length > 500) {
      return { ok: false, error: "Too many changes in one save. Try fewer items." };
    }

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

    const validated: { id: string; status: TrackerItemStatus }[] = [];
    for (const row of updates) {
      const id = requireUuid(row?.id, "tracker item");
      if (!id.ok) return { ok: false, error: id.error };
      const status = requireTrackerItemStatus(row?.status);
      if (!status.ok) return { ok: false, error: status.error };
      validated.push({ id: id.value, status: status.value });
    }

    const ids = validated.map((v) => v.id);
    const { data: owned, error: ownedError } = await supabase
      .from("campaign_tracker_items")
      .select("id, status")
      .eq("campaign_id", campaignIdResult.value)
      .in("id", ids);

    if (ownedError) {
      return failFromDb(
        ownedError,
        { action: "updateTrackerItemStatuses", campaignId: campaignIdResult.value },
        "Failed to verify tracker items."
      );
    }

    const ownedById = new Map((owned ?? []).map((r) => [r.id, r.status]));
    if (ownedById.size !== ids.length) {
      return {
        ok: false,
        error: "One or more items do not belong to this campaign.",
      };
    }

    const today = campaignTodayKey();

    for (const row of validated) {
      const orig = ownedById.get(row.id);
      const patch: {
        status: TrackerItemStatus;
        go_live_date?: string | null;
      } = {
        status: row.status,
      };
      if (row.status === "live" && orig !== "live") {
        patch.go_live_date = today;
      } else if (row.status !== "live" && orig === "live") {
        patch.go_live_date = null;
      }

      const { error } = await supabase
        .from("campaign_tracker_items")
        .update(patch)
        .eq("id", row.id)
        .eq("campaign_id", campaignIdResult.value);

      if (error) {
        return failFromDb(
          error,
          {
            action: "updateTrackerItemStatuses",
            campaignId: campaignIdResult.value,
            meta: { itemId: row.id },
          },
          "Failed to save tracker changes."
        );
      }
    }

    revalidatePath(`/campaigns/${campaignIdResult.value}/tracker`);
    revalidatePath("/dashboard");
    revalidatePath("/tracker");
    revalidatePath("/campaign-status");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, {
      action: "updateTrackerItemStatuses",
      campaignId,
    });
  }
}

/** Update go-live dates for live tracker items (Change Date flow). */
export async function updateTrackerGoLiveDates(
  campaignId: string,
  itemIds: string[],
  date: string
): Promise<ActionResult> {
  try {
    await requireUser();

    const campaignIdResult = requireUuid(campaignId, "campaign");
    if (!campaignIdResult.ok) return { ok: false, error: campaignIdResult.error };

    const ids = requireUuidList(itemIds, "tracker item");
    if (!ids.ok) return { ok: false, error: ids.error };
    if (ids.value.length === 0) {
      return { ok: false, error: "No items selected." };
    }
    if (ids.value.length > 500) {
      return { ok: false, error: "Too many items selected." };
    }

    const dateResult = requireGoLiveDate(date);
    if (!dateResult.ok) return { ok: false, error: dateResult.error };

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

    const { data: liveItems, error: liveError } = await supabase
      .from("campaign_tracker_items")
      .select("id, status")
      .eq("campaign_id", campaignIdResult.value)
      .in("id", ids.value);

    if (liveError) {
      return failFromDb(
        liveError,
        { action: "updateTrackerGoLiveDates", campaignId: campaignIdResult.value },
        "Failed to verify tracker items."
      );
    }

    const rows = liveItems ?? [];
    if (rows.length !== ids.value.length) {
      return {
        ok: false,
        error: "One or more items do not belong to this campaign.",
      };
    }
    if (rows.some((r) => r.status !== "live")) {
      return {
        ok: false,
        error: "Go-live date can only be changed for Live items.",
      };
    }

    const { error } = await supabase
      .from("campaign_tracker_items")
      .update({ go_live_date: dateResult.value })
      .eq("campaign_id", campaignIdResult.value)
      .in("id", ids.value);

    if (error) {
      return failFromDb(
        error,
        { action: "updateTrackerGoLiveDates", campaignId: campaignIdResult.value },
        "Failed to update go-live date."
      );
    }

    revalidatePath(`/campaigns/${campaignIdResult.value}/tracker`);
    revalidatePath("/dashboard");
    revalidatePath("/campaign-status");
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(error, {
      action: "updateTrackerGoLiveDates",
      campaignId,
    });
  }
}

/** Admin campaign lifecycle status change (Active / Inactive / Archived). */
export async function updateCampaignStatus(
  campaignId: string,
  status: string
): Promise<ActionResult & { status?: CampaignStatus }> {
  try {
    await requireAdmin();

    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const next = requireCampaignStatus(status);
    if (!next.ok) return { ok: false, error: next.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("campaigns")
      .update({ status: next.value })
      .eq("id", id.value)
      .select("id, status")
      .maybeSingle();

    if (error) {
      return failFromDb(
        error,
        { action: "updateCampaignStatus", campaignId: id.value },
        "Failed to update campaign status."
      );
    }
    if (!data) {
      return { ok: false, error: "Campaign not found." };
    }

    revalidatePath(`/campaigns/${id.value}`);
    revalidatePath(`/campaigns/${id.value}/tracker`);
    revalidatePath("/dashboard");
    revalidatePath("/campaign-builder");
    return { ok: true, status: data.status as CampaignStatus };
  } catch (error) {
    return toCaughtActionFailure(error, {
      action: "updateCampaignStatus",
      campaignId,
    });
  }
}
