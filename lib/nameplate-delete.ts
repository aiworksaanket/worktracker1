import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/types/database";

export type DeleteNameplateResult =
  | { ok: true }
  | { ok: false; error: string };

/** Removes a nameplate from the global library and all campaign references. */
export async function deleteNameplateCascade(
  supabase: SupabaseClient<Database>,
  nameplateId: string
): Promise<DeleteNameplateResult> {
  const { error } = await supabase.rpc("delete_nameplate_cascade", {
    p_nameplate_id: nameplateId,
  });

  if (!error) return { ok: true };

  if (
    error.message.includes("delete_nameplate_cascade") ||
    error.message.includes("Could not find the function")
  ) {
    return deleteNameplateCascadeManual(supabase, nameplateId);
  }

  return { ok: false, error: error.message };
}

async function deleteNameplateCascadeManual(
  supabase: SupabaseClient<Database>,
  nameplateId: string
): Promise<DeleteNameplateResult> {
  const { error: historyError } = await supabase
    .from("campaign_tracker_history")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (historyError) return { ok: false, error: historyError.message };

  const { error: itemsError } = await supabase
    .from("campaign_tracker_items")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (itemsError) return { ok: false, error: itemsError.message };

  const { error: structNpError } = await supabase
    .from("campaign_structure_nameplates")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (structNpError) return { ok: false, error: structNpError.message };

  const { error: templateNpError } = await supabase
    .from("campaign_type_region_tactic_nameplates")
    .delete()
    .eq("nameplate_id", nameplateId);
  if (templateNpError) return { ok: false, error: templateNpError.message };

  const { data: deleted, error: npError } = await supabase
    .from("nameplates")
    .delete()
    .eq("id", nameplateId)
    .select("id")
    .maybeSingle();

  if (npError) return { ok: false, error: npError.message };
  if (!deleted) {
    return {
      ok: false,
      error:
        "Nameplate could not be deleted. Run the latest SQL in supabase/schema.sql (Nameplate delete section).",
    };
  }

  return { ok: true };
}
