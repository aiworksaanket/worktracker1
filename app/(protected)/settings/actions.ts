"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import {
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { createClient } from "@/lib/supabase/server";
import { requireEntityName } from "@/lib/validation/domain";
import { requireUuid } from "@/lib/validation/primitives";

function revalidatePacingSurfaces(slug: string) {
  revalidatePath("/settings");
  revalidatePath("/settings/campaign-pacing");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard", "layout");
  revalidatePath("/pacing");
  revalidatePath("/pacing", "layout");
  revalidatePath(`/pacing/${slug}`);
}

function revalidateTimelineSettings() {
  revalidatePath("/settings");
  revalidatePath("/settings/campaign-timeline");
  revalidatePath("/timeline");
}

/**
 * Toggle Include Evergreen for one campaign's Timeline generation.
 * Admin only. Affects the next Generate only — not existing in-memory reports.
 */
export async function setCampaignIncludeEvergreen(
  campaignId: string,
  includeEvergreen: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (typeof includeEvergreen !== "boolean") {
      return { ok: false, error: "Invalid Evergreen setting." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("campaigns")
      .update({ include_evergreen: includeEvergreen })
      .eq("id", id.value)
      .select("id")
      .maybeSingle();

    if (error) {
      return failFromDb(
        error,
        { action: "setCampaignIncludeEvergreen", meta: { campaignId: id.value } },
        "Failed to update campaign Evergreen setting."
      );
    }
    if (!data) {
      return { ok: false, error: "Campaign not found." };
    }

    revalidateTimelineSettings();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "setCampaignIncludeEvergreen", meta: { campaignId } },
      "Failed to update campaign Evergreen setting."
    );
  }
}

/**
 * Toggle Include Tactic Summary for one campaign's Timeline generation.
 * Admin only. Affects the next Generate only — not existing in-memory reports.
 */
export async function setCampaignIncludeTacticSummary(
  campaignId: string,
  includeTacticSummary: boolean
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (typeof includeTacticSummary !== "boolean") {
      return { ok: false, error: "Invalid Tactic Summary setting." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("campaigns")
      .update({ include_tactic_summary: includeTacticSummary })
      .eq("id", id.value)
      .select("id")
      .maybeSingle();

    if (error) {
      return failFromDb(
        error,
        {
          action: "setCampaignIncludeTacticSummary",
          meta: { campaignId: id.value },
        },
        "Failed to update campaign Tactic Summary setting."
      );
    }
    if (!data) {
      return { ok: false, error: "Campaign not found." };
    }

    revalidateTimelineSettings();
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "setCampaignIncludeTacticSummary", meta: { campaignId } },
      "Failed to update campaign Tactic Summary setting."
    );
  }
}

/**
 * Update the display name for one pacing view (Settings → Dashboard).
 * Admin only. Updates sidebar, Dashboard cards, and Campaign Pacing headers.
 */
export async function setPacingViewLabel(
  viewId: string,
  label: string
): Promise<ActionResult> {
  try {
    await requireAdmin();

    const id = requireUuid(viewId, "pacing view");
    if (!id.ok) return { ok: false, error: id.error };

    const nextLabel = requireEntityName(label, "Display name");
    if (!nextLabel.ok) return { ok: false, error: nextLabel.error };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("pacing_views")
      .update({ label: nextLabel.value })
      .eq("id", id.value)
      .select("id, slug")
      .maybeSingle();

    if (error) {
      return failFromDb(
        error,
        { action: "setPacingViewLabel", meta: { viewId: id.value } },
        "Failed to update pacing display name."
      );
    }
    if (!data) {
      return { ok: false, error: "Pacing view not found." };
    }

    revalidatePacingSurfaces(data.slug);
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "setPacingViewLabel", meta: { viewId } },
      "Failed to update pacing display name."
    );
  }
}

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

    revalidatePacingSurfaces(data.slug);
    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "setPacingViewShowPacing", meta: { viewId } },
      "Failed to update pacing visibility."
    );
  }
}
