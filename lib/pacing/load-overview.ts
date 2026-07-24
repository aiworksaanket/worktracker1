import type { SupabaseClient } from "@supabase/supabase-js";

import {
  enrichCampaignRow,
  expectedSpendToDate,
} from "@/lib/pacing/calculate";
import {
  PACING_TACTIC_ORDER,
  PACING_VIEW_CAMPAIGN_TYPE,
  PACING_VIEW_LABELS,
  tacticNameToSlug,
  reportingRegionsForTactic,
} from "@/lib/pacing/constants";
import { buildOverviewFromRows } from "@/lib/pacing/rollups";
import { filterPacingDisplayRegions } from "@/lib/pacing/resolve-campaign";
import type { PacingOverviewData, PacingTacticSummary } from "@/lib/pacing/types";
import { dbRowToDomain } from "@/lib/pacing-sync/run-sync";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

function buildEmptyOverview(
  viewSlug: string,
  viewLabel: string,
  dataAsOf: string | null,
  campaignType?: string
): PacingOverviewData {
  const resolvedCampaignType =
    campaignType ?? PACING_VIEW_CAMPAIGN_TYPE[viewSlug];
  const tactics: PacingTacticSummary[] = PACING_TACTIC_ORDER.map((tacticName) => ({
    tacticId: tacticName,
    tacticName,
    tacticSlug: tacticNameToSlug(tacticName),
    campaignCount: 0,
    regions: filterPacingDisplayRegions(
      resolvedCampaignType ?? "",
      tacticName,
      reportingRegionsForTactic(tacticName, resolvedCampaignType)
    ).map((regionCode, index) => ({
      regionCode,
      sortOrder: index,
      campaignCount: 0,
      totalBudget: 0,
      totalSpent: 0,
      totalExpected: 0,
      pacingPct: null,
      underCount: 0,
      onCount: 0,
      overCount: 0,
    })),
    underCount: 0,
    onCount: 0,
    overCount: 0,
  }));

  return {
    viewSlug,
    viewLabel,
    summary: {
      totalBudget: 0,
      amountSpent: 0,
      overallPacingPct: null,
      campaignCount: 0,
      behindCount: 0,
      onCount: 0,
      overCount: 0,
    },
    tactics,
    dataAsOf,
    isSampleData: false,
  };
}

export async function loadPacingOverview(
  supabase: DbClient,
  viewSlug: string
): Promise<PacingOverviewData> {
  const { data: tactics } = await supabase
    .from("tactics")
    .select("id, name")
    .eq("active", true);
  const tacticIdByName = new Map((tactics ?? []).map((t) => [t.name, t.id]));

  const { data: view, error: viewErr } = await supabase
    .from("pacing_views")
    .select("id, slug, label, campaign_type")
    .eq("slug", viewSlug)
    .maybeSingle();

  const viewLabel = view?.label ?? PACING_VIEW_LABELS[viewSlug] ?? viewSlug;

  if (viewErr || !view) {
    return buildEmptyOverview(viewSlug, viewLabel, null);
  }

  const { data: dbRows } = await supabase
    .from("pacing_campaign_rows")
    .select("*")
    .eq("pacing_view_id", view.id)
    .eq("is_active", true);

  const { data: rollups } = await supabase
    .from("pacing_region_rollups")
    .select("*")
    .eq("pacing_view_id", view.id)
    .order("sort_order", { ascending: true });

  const { data: lastSync } = await supabase
    .from("pacing_sync_runs")
    .select("finished_at")
    .eq("pacing_view_id", view.id)
    .eq("status", "success")
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const dataAsOf = lastSync?.finished_at ?? null;

  if (!dbRows?.length && !rollups?.length) {
    return buildEmptyOverview(view.slug, view.label, dataAsOf, view.campaign_type);
  }

  const rows = (dbRows ?? []).map((r) => enrichCampaignRow(dbRowToDomain(r)));
  const expectedFn = (row: {
    budget: number;
    flightStart: string | null;
    flightEnd: string | null;
  }) => expectedSpendToDate(row.budget, row.flightStart, row.flightEnd);

  // Prefer live campaign rows so display-region rules (e.g. ITTT YouTube → PAC)
  // stay correct even when stored rollups still use an older region list.
  if (rows.length > 0) {
    return buildOverviewFromRows(
      view.slug,
      view.label,
      rows,
      tacticIdByName,
      expectedFn,
      dataAsOf,
      false,
      view.campaign_type
    );
  }

  if (rollups && rollups.length > 0) {
    const tacticsSummary: PacingTacticSummary[] = PACING_TACTIC_ORDER.map(
      (tacticName) => {
        const tacticId = tacticIdByName.get(tacticName) ?? "";
        const tacticRollups = rollups.filter((r) => r.tactic_id === tacticId);
        let underCount = 0;
        let onCount = 0;
        let overCount = 0;
        for (const r of tacticRollups) {
          underCount += r.under_count;
          onCount += r.on_count;
          overCount += r.over_count;
        }
        const rollupByRegion = new Map(
          tacticRollups.map((r) => [r.region_code, r])
        );
        const regions = filterPacingDisplayRegions(
          view.campaign_type,
          tacticName,
          reportingRegionsForTactic(tacticName, view.campaign_type)
        ).map((regionCode, index) => {
          const r = rollupByRegion.get(regionCode);
          if (r) {
            return {
              regionCode,
              sortOrder: index,
              campaignCount: r.campaign_count,
              totalBudget: Number(r.total_budget),
              totalSpent: Number(r.total_spent),
              totalExpected: Number(r.total_expected),
              pacingPct: r.pacing_pct !== null ? Number(r.pacing_pct) : null,
              underCount: r.under_count,
              onCount: r.on_count,
              overCount: r.over_count,
            };
          }
          return {
            regionCode,
            sortOrder: index,
            campaignCount: 0,
            totalBudget: 0,
            totalSpent: 0,
            totalExpected: 0,
            pacingPct: null,
            underCount: 0,
            onCount: 0,
            overCount: 0,
          };
        });
        return {
          tacticId,
          tacticName,
          tacticSlug: tacticNameToSlug(tacticName),
          campaignCount: tacticRollups.reduce(
            (sum, r) => sum + r.campaign_count,
            0
          ),
          regions,
          underCount,
          onCount,
          overCount,
        };
      }
    );

    return {
      viewSlug: view.slug,
      viewLabel: view.label,
      summary: {
        totalBudget: 0,
        amountSpent: 0,
        overallPacingPct: null,
        campaignCount: 0,
        behindCount: 0,
        onCount: 0,
        overCount: 0,
      },
      tactics: tacticsSummary,
      dataAsOf,
      isSampleData: false,
    };
  }

  return buildEmptyOverview(view.slug, view.label, dataAsOf, view.campaign_type);
}
