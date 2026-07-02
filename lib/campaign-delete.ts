import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

export type DeleteCampaignResult =
  | { ok: true }
  | { ok: false; error: string };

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
  const { data: structures, error: structFetchError } = await supabase
    .from("campaign_structures")
    .select("id")
    .eq("campaign_id", campaignId);

  if (structFetchError) return { ok: false, error: structFetchError.message };

  const structureIds = (structures ?? []).map((s) => s.id);

  const { error: historyError } = await supabase
    .from("campaign_tracker_history")
    .delete()
    .eq("campaign_id", campaignId);
  if (historyError) return { ok: false, error: historyError.message };

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .eq("campaign_id", campaignId);
  if (itemsError) return { ok: false, error: itemsError.message };

  if (structureIds.length > 0) {
    const { error: langError } = await supabase
      .from("campaign_structure_languages")
      .delete()
      .in("campaign_structure_id", structureIds);
    if (langError) return { ok: false, error: langError.message };

    const { error: npError } = await supabase
      .from("campaign_structure_nameplates")
      .delete()
      .in("campaign_structure_id", structureIds);
    if (npError) return { ok: false, error: npError.message };
  }

  const { error: structError } = await supabase
    .from("campaign_structures")
    .delete()
    .eq("campaign_id", campaignId);
  if (structError) return { ok: false, error: structError.message };

  const { data: deleted, error: campaignError } = await supabase
    .from("campaigns")
    .delete()
    .eq("id", campaignId)
    .select("id")
    .maybeSingle();

  if (campaignError) return { ok: false, error: campaignError.message };
  if (!deleted) {
    return {
      ok: false,
      error:
        "Campaign could not be deleted. Run the latest SQL in supabase/schema.sql (Admin campaign delete section).",
    };
  }

  return { ok: true };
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

  if (!error) return { ok: true };

  if (isMissingRpc(error.message)) {
    return deleteCampaignCascadeManual(supabase, campaignId);
  }

  return { ok: false, error: error.message };
}
