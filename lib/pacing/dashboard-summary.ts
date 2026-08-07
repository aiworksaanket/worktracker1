import type { SupabaseClient } from "@supabase/supabase-js";

import { PACING_VIEW_LABELS } from "@/lib/pacing/constants";
import { listActivePacingViews } from "@/lib/pacing/visibility";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

/**
 * Dashboard-facing campaign-type summary — read directly from
 * `pacing_view_rollups` (computed during sync). No calculation happens
 * here or in the Dashboard UI; this is a pure read + shape mapping.
 *
 * All active pacing views keep a Dashboard slot. When Settings turns
 * Show Pacing OFF, the card still renders as an empty placeholder so the
 * layout does not collapse. Campaign Pacing nav/pages still hide OFF views.
 */
export type PacingDashboardCardData = {
  viewSlug: string;
  viewLabel: string;
  /** Settings: when false, Dashboard shows an empty container for this slot. */
  showPacing: boolean;
  totalBudget: number;
  amountSpent: number;
  campaignSpendPct: number | null;
  campaignCount: number;
  underCount: number;
  onCount: number;
  overCount: number;
  lastSyncAt: string | null;
};

function emptyCard(
  viewSlug: string,
  viewLabel: string | undefined,
  showPacing: boolean
): PacingDashboardCardData {
  return {
    viewSlug,
    viewLabel: viewLabel ?? PACING_VIEW_LABELS[viewSlug] ?? viewSlug,
    showPacing,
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
 * Loads one summary card slot per active pacing view (stable Dashboard layout).
 * OFF views return showPacing=false with zeroed metrics for the empty shell.
 */
export async function loadPacingDashboardSummaries(
  supabase: DbClient
): Promise<PacingDashboardCardData[]> {
  const views = await listActivePacingViews(supabase);
  if (views.length === 0) return [];

  const visibleIds = views.filter((v) => v.show_pacing).map((v) => v.id);
  const { data: rollups } =
    visibleIds.length > 0
      ? await supabase
          .from("pacing_view_rollups")
          .select("*")
          .in("pacing_view_id", visibleIds)
      : { data: [] as never[] };

  const rollupByViewId = new Map((rollups ?? []).map((r) => [r.pacing_view_id, r]));

  return views.map((view) => {
    if (!view.show_pacing) {
      return emptyCard(view.slug, view.label, false);
    }

    const rollup = rollupByViewId.get(view.id);
    if (!rollup) {
      return emptyCard(view.slug, view.label, true);
    }

    return {
      viewSlug: view.slug,
      viewLabel: view.label,
      showPacing: true,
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
