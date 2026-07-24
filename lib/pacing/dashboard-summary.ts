import type { SupabaseClient } from "@supabase/supabase-js";

import { shouldShowPacingViewOnDashboard } from "@/lib/campaign-visibility";
import { PACING_VIEW_LABELS, PACING_VIEW_SLUGS } from "@/lib/pacing/constants";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

/**
 * Dashboard-facing campaign-type summary — read directly from
 * `pacing_view_rollups` (computed during sync). No calculation happens
 * here or in the Dashboard UI; this is a pure read + shape mapping.
 */
export type PacingDashboardCardData = {
  viewSlug: string;
  viewLabel: string;
  totalBudget: number;
  amountSpent: number;
  campaignSpendPct: number | null;
  campaignCount: number;
  underCount: number;
  onCount: number;
  overCount: number;
  lastSyncAt: string | null;
};

export type PacingDashboardVisibility = {
  /** Types with ≥1 dashboard-visible WorkTracker campaign. */
  activeCampaignTypes: Iterable<string>;
  /** All distinct campaign_type values on WorkTracker campaigns (any status). */
  knownCampaignTypes: Iterable<string>;
};

function emptyCard(viewSlug: string): PacingDashboardCardData {
  return {
    viewSlug,
    viewLabel: PACING_VIEW_LABELS[viewSlug] ?? viewSlug,
    totalBudget: 0,
    amountSpent: 0,
    campaignSpendPct: null,
    campaignCount: 0,
    underCount: 0,
    onCount: 0,
    overCount: 0,
    lastSyncAt: null,
  };
}

/**
 * Loads one campaign-type summary card per active pacing view, in
 * PACING_VIEW_SLUGS order, for the Dashboard's Campaign Spend cards.
 *
 * Sheet-only views (no matching WorkTracker campaign, e.g. P&S today) always
 * show their rollup. Views that map to Builder campaigns are hidden only when
 * every matching campaign is Inactive/Archived.
 */
export async function loadPacingDashboardSummaries(
  supabase: DbClient,
  visibility?: PacingDashboardVisibility
): Promise<PacingDashboardCardData[]> {
  const { data: views } = await supabase
    .from("pacing_views")
    .select("id, slug, label, campaign_type")
    .eq("active", true);

  if (!views || views.length === 0) {
    return PACING_VIEW_SLUGS.map((slug) => emptyCard(slug));
  }

  const viewIds = views.map((v) => v.id);
  const { data: rollups } = await supabase
    .from("pacing_view_rollups")
    .select("*")
    .in("pacing_view_id", viewIds);

  const rollupByViewId = new Map((rollups ?? []).map((r) => [r.pacing_view_id, r]));
  const viewBySlug = new Map(views.map((v) => [v.slug, v]));

  return PACING_VIEW_SLUGS.map((slug) => {
    const view = viewBySlug.get(slug);
    if (!view) return emptyCard(slug);

    if (
      visibility &&
      !shouldShowPacingViewOnDashboard(
        view.campaign_type,
        visibility.activeCampaignTypes,
        visibility.knownCampaignTypes
      )
    ) {
      return { ...emptyCard(slug), viewLabel: view.label };
    }

    const rollup = rollupByViewId.get(view.id);
    if (!rollup) {
      return { ...emptyCard(slug), viewLabel: view.label };
    }

    return {
      viewSlug: slug,
      viewLabel: view.label,
      totalBudget: Number(rollup.total_budget),
      amountSpent: Number(rollup.amount_spent),
      campaignSpendPct:
        rollup.campaign_spend_pct !== null ? Number(rollup.campaign_spend_pct) : null,
      campaignCount: rollup.campaign_count,
      underCount: rollup.under_count,
      onCount: rollup.on_count,
      overCount: rollup.over_count,
      lastSyncAt: rollup.last_sync_at,
    };
  });
}
