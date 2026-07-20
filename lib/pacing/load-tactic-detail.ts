import type { SupabaseClient } from "@supabase/supabase-js";

import { buildCampaignTableRows } from "@/lib/pacing/campaign-table";
import { buildViewSummary, enrichCampaignRow } from "@/lib/pacing/calculate";
import {
  PACING_VIEW_LABELS,
  tacticNameToSlug,
} from "@/lib/pacing/constants";
import { isPacingEligible } from "@/lib/pacing/status";
import type { PacingTacticDetailData } from "@/lib/pacing/types";
import { dbRowToDomain } from "@/lib/pacing-sync/run-sync";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

export async function loadPacingTacticDetail(
  supabase: DbClient,
  viewSlug: string,
  tacticName: string
): Promise<PacingTacticDetailData | null> {
  const { data: tacticRow } = await supabase
    .from("tactics")
    .select("id, name")
    .eq("name", tacticName)
    .eq("active", true)
    .maybeSingle();

  if (!tacticRow) return null;

  const { data: view, error: viewErr } = await supabase
    .from("pacing_views")
    .select("id, slug, label, campaign_type")
    .eq("slug", viewSlug)
    .maybeSingle();

  const viewLabel = view?.label ?? PACING_VIEW_LABELS[viewSlug] ?? viewSlug;

  if (viewErr || !view) {
    return {
      viewSlug,
      viewLabel,
      tacticId: tacticRow.id,
      tacticName,
      tacticSlug: tacticNameToSlug(tacticName),
      summary: {
        totalBudget: 0,
        amountSpent: 0,
        overallPacingPct: null,
        campaignCount: 0,
        behindCount: 0,
        onCount: 0,
        overCount: 0,
      },
      campaigns: [],
      dataAsOf: null,
    };
  }

  const { data: dbRows } = await supabase
    .from("pacing_campaign_rows")
    .select("*")
    .eq("pacing_view_id", view.id)
    .eq("tactic_id", tacticRow.id)
    .eq("is_active", true);

  const { data: lastSync } = await supabase
    .from("pacing_sync_runs")
    .select("finished_at")
    .eq("pacing_view_id", view.id)
    .eq("status", "success")
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const dataAsOf = lastSync?.finished_at ?? null;
  const rows = (dbRows ?? [])
    .map((r) => enrichCampaignRow(dbRowToDomain(r)))
    .filter(isPacingEligible);

  return {
    viewSlug: view.slug,
    viewLabel: view.label,
    tacticId: tacticRow.id,
    tacticName,
    tacticSlug: tacticNameToSlug(tacticName),
    summary: buildViewSummary(rows),
    campaigns: buildCampaignTableRows(rows, tacticName, view.campaign_type),
    dataAsOf,
  };
}
