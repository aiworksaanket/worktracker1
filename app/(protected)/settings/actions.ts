"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import {
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { createClient } from "@/lib/supabase/server";
import { requireUuid } from "@/lib/validation/primitives";

/**
 * Toggle Show Pacing for one pacing view (Settings → Dashboard).
 * Admin only. Does not affect sync or stored pacing data.
 */
export async function setPacingViewShowPacing(
  viewId: string,
  showPacing: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(viewId, "pacing view");
    if (!id.ok) return { ok: false, error: id.error };

    if (typeof showPacing !== "boolean") {
      return { ok: false, error: "Invalid Show Pacing value." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("pacing_views")
      .update({ show_pacing: showPacing })
      .eq("id", id.value)
      .select("id, slug")
      .maybeSingle();

    if (error) {
      return failFromDb(
        error,
        { action: "setPacingViewShowPacing", meta: { viewId: id.value } },
        "Failed to update pacing visibility."
      );
    }
    if (!data) {
      return { ok: false, error: "Pacing view not found." };
    }

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    revalidatePath("/pacing");
    revalidatePath(`/pacing/${data.slug}`);
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "setPacingViewShowPacing", meta: { viewId } },
      "Failed to update pacing visibility."
    );
  }
}
