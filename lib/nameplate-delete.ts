import type { SupabaseClient } from "@supabase/supabase-js";

import {
  actionFail,
  actionOk,
  failFromDb,
  type ActionResult,
} from "@/lib/errors/action-result";
import type { Database } from "@/types/database";

export type DeleteNameplateResult = ActionResult;

/** Removes a nameplate from the global library and all campaign references. */
export async function deleteNameplateCascade(
  supabase: SupabaseClient<Database>,
  nameplateId: string
): Promise<DeleteNameplateResult> {
  const { error } = await supabase.rpc("delete_nameplate_cascade", {
    p_nameplate_id: nameplateId,
  });

  if (!error) return actionOk();

  if (
    error.message.includes("delete_nameplate_cascade") ||
    error.message.includes("Could not find the function")
  ) {
    return deleteNameplateCascadeManual(supabase, nameplateId);
  }

  return failFromDb(
    error,
    { action: "deleteNameplateCascade", meta: { nameplateId } },
    "Failed to delete the nameplate."
  );
}

async function deleteNameplateCascadeManual(
  supabase: SupabaseClient<Database>,
  nameplateId: string
): Promise<DeleteNameplateResult> {
  const ctx = { action: "deleteNameplateCascadeManual", meta: { nameplateId } };

  const { error: historyError } = await supabase
    .from("campaign_tracker_history")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (historyError) {
    return failFromDb(historyError, ctx, "Failed to delete nameplate history.");
  }

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (itemsError) {
    return failFromDb(itemsError, ctx, "Failed to delete tracker items for this nameplate.");
  }

  const { error: structNpError } = await supabase
    .from("campaign_structure_nameplates")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (structNpError) {
    return failFromDb(structNpError, ctx, "Failed to remove nameplate from structures.");
  }

    const { error: templateNpError } = await supabase
      .from("campaign_type_region_tactic_nameplates")
      .delete()
      .eq("nameplate_id", nameplateId);
    if (templateNpError) {
      return failFromDb(templateNpError, ctx, "Failed to remove nameplate from templates.");
    }

    const { error: membershipError } = await supabase
      .from("nameplate_group_members")
      .delete()
      .eq("nameplate_id", nameplateId);
    if (membershipError) {
      return failFromDb(
        membershipError,
        ctx,
        "Failed to remove nameplate from groups."
      );
    }

    const { data: deleted, error: npError } = await supabase
    .from("nameplates")
    .delete()
    .eq("id", nameplateId)
    .select("id")
    .maybeSingle();

  if (npError) {
    return failFromDb(npError, ctx, "Failed to delete the nameplate.");
  }
  if (!deleted) {
    return actionFail(
      "Nameplate could not be deleted. Ask an admin to apply the latest database schema."
    );
  }

  return actionOk();
}
