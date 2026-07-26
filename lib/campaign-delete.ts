import type { SupabaseClient } from "@supabase/supabase-js";

import {
  actionFail,
  actionOk,
  failFromDb,
  type ActionResult,
} from "@/lib/errors/action-result";
import type { Database } from "@/types/database";

export type DeleteCampaignResult = ActionResult;

function isMissingRpc(errorMessage: string): boolean {
  return (
    errorMessage.includes("delete_campaign_cascade") ||
    errorMessage.includes("Could not find the function")
  );
}

/** Fallback when the Postgres RPC has not been deployed yet. */
async function deleteCampaignCascadeManual(
  supabase: SupabaseClient<Database>,
  campaignId: string
): Promise<DeleteCampaignResult> {
  const ctx = { action: "deleteCampaignCascadeManual", campaignId };

  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id")
    .eq("campaign_id", campaignId);

  if (structFetchError) {
    return failFromDb(structFetchError, ctx, "Failed to load campaign structures.");
  }

  const structureIds = (structures ?? []).map((s) => s.id);

  const { error: historyError } = await supabase
    .from("campaign_tracker_history")
    .delete()
    .eq("campaign_id", campaignId);
  if (historyError) {
    return failFromDb(historyError, ctx, "Failed to delete campaign history.");
  }

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .eq("campaign_id", campaignId);
  if (itemsError) {
    return failFromDb(itemsError, ctx, "Failed to delete tracker items.");
  }

  if (structureIds.length > 0) {
    const { error: langError } = await supabase
      .from("campaign_structure_languages")
      .delete()
      .in("campaign_structure_id", structureIds);
    if (langError) {
      return failFromDb(langError, ctx, "Failed to delete structure languages.");
    }

    const { error: npError } = await supabase
      .from("campaign_structure_nameplates")
      .delete()
      .in("campaign_structure_id", structureIds);
    if (npError) {
      return failFromDb(npError, ctx, "Failed to delete structure nameplates.");
    }
  }

  const { error: structError } = await supabase
    .from("campaign_structures")
    .delete()
    .eq("campaign_id", campaignId);
  if (structError) {
    return failFromDb(structError, ctx, "Failed to delete campaign structures.");
  }

  const { data: deleted, error: campaignError } = await supabase
    .from("campaigns")
    .delete()
    .eq("id", campaignId)
    .select("id")
    .maybeSingle();

  if (campaignError) {
    return failFromDb(campaignError, ctx, "Failed to delete the campaign.");
  }
  if (!deleted) {
    return actionFail(
      "Campaign could not be deleted. Ask an admin to apply the latest database schema."
    );
  }

  return actionOk();
}

/**
 * Hard-delete a campaign and all generated child rows.
 * Prefers the `delete_campaign_cascade` Postgres function (SECURITY DEFINER).
 */
export async function deleteCampaignCascade(
  supabase: SupabaseClient<Database>,
  campaignId: string
): Promise<DeleteCampaignResult> {
  const { error } = await supabase.rpc("delete_campaign_cascade", {
    p_campaign_id: campaignId,
  });

  if (!error) return actionOk();

  if (isMissingRpc(error.message)) {
    return deleteCampaignCascadeManual(supabase, campaignId);
  }

  return failFromDb(
    error,
    { action: "deleteCampaignCascade", campaignId },
    "Failed to delete the campaign."
  );
}
