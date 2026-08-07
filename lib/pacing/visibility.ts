import "server-only";

import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";

import { PACING_VIEW_SLUGS } from "@/lib/pacing/constants";
import type { PacingViewVisibilityRow } from "@/lib/pacing/visibility-types";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type { PacingViewVisibilityRow } from "@/lib/pacing/visibility-types";

type DbClient = SupabaseClient<Database>;

function sortPacingViews(
  views: PacingViewVisibilityRow[]
): PacingViewVisibilityRow[] {
  const rank = new Map(
    PACING_VIEW_SLUGS.map((slug, index) => [slug, index] as const)
  );
  return [...views].sort((a, b) => {
    const ra = rank.get(a.slug as (typeof PACING_VIEW_SLUGS)[number]);
    const rb = rank.get(b.slug as (typeof PACING_VIEW_SLUGS)[number]);
    if (ra !== undefined && rb !== undefined) return ra - rb;
    if (ra !== undefined) return -1;
    if (rb !== undefined) return 1;
    return a.created_at.localeCompare(b.created_at);
  });
}

/** All active pacing views (includes show_pacing = false). Used by Settings + Dashboard slots. */
export async function listActivePacingViews(
  supabase: DbClient
): Promise<PacingViewVisibilityRow[]> {
  const { data } = await supabase
    .from("pacing_views")
    .select("id, slug, label, campaign_type, active, show_pacing, created_at")
    .eq("active", true)
    .order("created_at", { ascending: true });

  return sortPacingViews((data ?? []) as PacingViewVisibilityRow[]);
}

/** @deprecated Prefer listActivePacingViews — same behavior. */
export async function listPacingViewsForSettings(
  supabase: DbClient
): Promise<PacingViewVisibilityRow[]> {
  return listActivePacingViews(supabase);
}

/** Active pacing views with Show Pacing ON — Dashboard + Pacing nav/pages. */
export async function listVisiblePacingViews(
  supabase: DbClient
): Promise<PacingViewVisibilityRow[]> {
  const { data } = await supabase
    .from("pacing_views")
    .select("id, slug, label, campaign_type, active, show_pacing, created_at")
    .eq("active", true)
    .eq("show_pacing", true)
    .order("created_at", { ascending: true });

  return sortPacingViews((data ?? []) as PacingViewVisibilityRow[]);
}

export async function isPacingViewVisible(
  supabase: DbClient,
  viewSlug: string
): Promise<boolean> {
  const { data } = await supabase
    .from("pacing_views")
    .select("show_pacing, active")
    .eq("slug", viewSlug)
    .maybeSingle();

  if (!data) return false;
  return data.active === true && data.show_pacing === true;
}

/** First visible pacing href, or `/pacing` when none are shown. */
export async function firstVisiblePacingHref(
  supabase: DbClient
): Promise<string> {
  const views = await listVisiblePacingViews(supabase);
  const first = views[0];
  return first ? `/pacing/${first.slug}` : "/pacing";
}

/**
 * Redirect to `/pacing` when the view is missing or Show Pacing is OFF.
 * Sync is unaffected — this is UI-only.
 */
export async function redirectIfPacingViewHidden(
  viewSlug: string
): Promise<void> {
  const supabase = await createClient();
  const visible = await isPacingViewVisible(supabase, viewSlug);
  if (!visible) {
    redirect("/pacing");
  }
}
