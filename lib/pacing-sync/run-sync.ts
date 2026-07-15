import type { SupabaseClient } from "@supabase/supabase-js";

import {
  enrichCampaignRow,
  expectedSpendToDate,
  buildViewSummary,
} from "@/lib/pacing/calculate";
import { PACING_SHEET_TACTICS, PACING_TACTIC_ORDER } from "@/lib/pacing/constants";
import { buildRegionRollupsForTacticAccurate } from "@/lib/pacing/rollups";
import type { PacingCampaignRow } from "@/lib/pacing/types";
import { classifyRowForPacingView } from "@/lib/pacing/view-import";
import { fetchAllTacticSheetRows } from "@/lib/pacing-sync/fetch-rows";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

export type SyncPacingResult =
  | {
      ok: true;
      rowsUpserted: number;
      rowsDeactivated: number;
      warnings: string[];
    }
  | { ok: false; error: string };

type ViewMeta = { id: string; slug: string; campaign_type: string };

function sheetNameToTacticName(sheetName: string): string | null {
  return PACING_SHEET_TACTICS[sheetName] ?? null;
}

/**
 * Syncs the pacing Google Sheet into Supabase for ALL active pacing views in
 * a single pass. The sheet is fetched once; each row's campaign type is
 * detected once (see lib/pacing/view-import.ts → lib/pacing/campaign-type.ts)
 * and routed to the matching view. This avoids re-fetching and re-classifying
 * the same sheet once per campaign type.
 *
 * `triggeredViewId` identifies which view's button was clicked — its counts
 * are returned to the caller, but every active view is refreshed in the same
 * pass so all Pacing pages and the Dashboard stay consistent with one sync.
 */
export async function syncPacingFromGoogleSheets(
  supabase: DbClient,
  triggeredViewId: string
): Promise<SyncPacingResult> {
  const warnings: string[] = [];

  const { data: views, error: viewsErr } = await supabase
    .from("pacing_views")
    .select("id, slug, campaign_type")
    .eq("active", true);

  if (viewsErr || !views || views.length === 0) {
    return { ok: false, error: "No active pacing views found." };
  }

  const viewMetas = views as ViewMeta[];
  const viewById = new Map(viewMetas.map((v) => [v.id, v]));
  if (!viewById.has(triggeredViewId)) {
    return { ok: false, error: "Pacing view metadata not found." };
  }

  // One sync run per view — each Pacing page shows its own "Data as of".
  const runIdByViewId = new Map<string, string>();
  for (const view of viewMetas) {
    const { data: syncRun, error: runErr } = await supabase
      .from("pacing_sync_runs")
      .insert({ pacing_view_id: view.id, status: "running" })
      .select("id")
      .single();
    if (runErr || !syncRun) {
      return { ok: false, error: runErr?.message ?? "Failed to start sync run." };
    }
    runIdByViewId.set(view.id, syncRun.id);
  }

  try {
    const { data: tactics } = await supabase
      .from("tactics")
      .select("id, name")
      .eq("active", true);

    const tacticIdByName = new Map((tactics ?? []).map((t) => [t.name, t.id]));

    const rawRows = await fetchAllTacticSheetRows();
    const seenKeysByView = new Map<string, Set<string>>(
      viewMetas.map((v) => [v.id, new Set<string>()])
    );
    const upsertedByView = new Map<string, number>(viewMetas.map((v) => [v.id, 0]));

    for (const raw of rawRows) {
      const tacticName = sheetNameToTacticName(raw.sheetName);
      if (!tacticName) {
        warnings.push(`Unknown sheet "${raw.sheetName}" — skipped.`);
        continue;
      }
      const tacticId = tacticIdByName.get(tacticName);
      if (!tacticId) {
        warnings.push(`Tactic "${tacticName}" not in database — skipped.`);
        continue;
      }

      // Campaign type is detected once per row here, then matched to a view.
      let matchedView: ViewMeta | undefined;
      let classified: ReturnType<typeof classifyRowForPacingView> = null;
      for (const view of viewMetas) {
        classified = classifyRowForPacingView(
          view.campaign_type,
          raw.campaignName,
          raw.flightStart,
          tacticName
        );
        if (classified) {
          matchedView = view;
          break;
        }
      }
      if (!matchedView || !classified) {
        continue;
      }

      const enriched = enrichCampaignRow({
        pacingViewId: matchedView.id,
        tacticId,
        externalRowKey: raw.externalRowKey,
        campaignNameRaw: raw.campaignName,
        campaignType: classified.campaignType,
        regionCode: classified.regionCode,
        budget: raw.budget,
        amountSpent: raw.amountSpent,
        flightStart: raw.flightStart,
        flightEnd: raw.flightEnd,
        isActive: true,
        isLive: classified.isLive,
      });

      seenKeysByView.get(matchedView.id)?.add(raw.externalRowKey);

      const { error: upsertErr } = await supabase.from("pacing_campaign_rows").upsert(
        {
          pacing_view_id: matchedView.id,
          tactic_id: tacticId,
          external_row_key: raw.externalRowKey,
          campaign_name_raw: enriched.campaignNameRaw,
          campaign_type: enriched.campaignType,
          region_code: enriched.regionCode,
          budget: enriched.budget,
          amount_spent: enriched.amountSpent,
          flight_start: enriched.flightStart,
          flight_end: enriched.flightEnd,
          pacing_pct: enriched.pacingPct,
          pacing_status: enriched.pacingStatus,
          is_active: true,
          is_live: enriched.isLive,
          last_synced_at: new Date().toISOString(),
          raw_payload: raw.rawPayload,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "external_row_key" }
      );

      if (upsertErr) {
        warnings.push(`Upsert failed for ${raw.campaignName}: ${upsertErr.message}`);
      } else {
        upsertedByView.set(matchedView.id, (upsertedByView.get(matchedView.id) ?? 0) + 1);
      }
    }

    const deactivatedByView = new Map<string, number>();

    for (const view of viewMetas) {
      const seenKeys = seenKeysByView.get(view.id) ?? new Set<string>();

      const { data: existing } = await supabase
        .from("pacing_campaign_rows")
        .select("id, external_row_key")
        .eq("pacing_view_id", view.id)
        .eq("is_active", true);

      let rowsDeactivated = 0;
      for (const row of existing ?? []) {
        if (!seenKeys.has(row.external_row_key)) {
          await supabase
            .from("pacing_campaign_rows")
            .update({ is_active: false, updated_at: new Date().toISOString() })
            .eq("id", row.id);
          rowsDeactivated += 1;
        }
      }
      deactivatedByView.set(view.id, rowsDeactivated);

      await recomputeRegionRollups(
        supabase,
        view.id,
        tacticIdByName,
        view.campaign_type
      );
      await recomputeViewSummaryRollup(supabase, view.id);

      const runId = runIdByViewId.get(view.id);
      if (runId) {
        await supabase
          .from("pacing_sync_runs")
          .update({
            status: "success",
            rows_upserted: upsertedByView.get(view.id) ?? 0,
            rows_deactivated: rowsDeactivated,
            warnings: warnings.length > 0 ? warnings : null,
            finished_at: new Date().toISOString(),
          })
          .eq("id", runId);
      }
    }

    return {
      ok: true,
      rowsUpserted: upsertedByView.get(triggeredViewId) ?? 0,
      rowsDeactivated: deactivatedByView.get(triggeredViewId) ?? 0,
      warnings,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed.";
    for (const view of viewMetas) {
      const runId = runIdByViewId.get(view.id);
      if (runId) {
        await supabase
          .from("pacing_sync_runs")
          .update({
            status: "error",
            error_message: message,
            finished_at: new Date().toISOString(),
          })
          .eq("id", runId);
      }
    }
    return { ok: false, error: message };
  }
}

async function recomputeRegionRollups(
  supabase: DbClient,
  viewId: string,
  tacticIdByName: Map<string, string>,
  campaignType: string
) {
  const { data: dbRows } = await supabase
    .from("pacing_campaign_rows")
    .select("*")
    .eq("pacing_view_id", viewId)
    .eq("is_active", true);

  const rows: PacingCampaignRow[] = (dbRows ?? []).map(dbRowToDomain);
  const expectedFn = (row: PacingCampaignRow) =>
    expectedSpendToDate(row.budget, row.flightStart, row.flightEnd);

  await supabase.from("pacing_region_rollups").delete().eq("pacing_view_id", viewId);

  const rollupInserts = [];

  for (const tacticName of PACING_TACTIC_ORDER) {
    const tacticId = tacticIdByName.get(tacticName);
    if (!tacticId) continue;
    const tacticRows = rows.filter((r) => r.tacticId === tacticId);
    const rollups = buildRegionRollupsForTacticAccurate(
      tacticName,
      tacticRows,
      expectedFn,
      campaignType
    );
    for (const rollup of rollups) {
      rollupInserts.push({
        pacing_view_id: viewId,
        tactic_id: tacticId,
        region_code: rollup.regionCode,
        sort_order: rollup.sortOrder,
        campaign_count: rollup.campaignCount,
        total_budget: rollup.totalBudget,
        total_spent: rollup.totalSpent,
        total_expected: rollup.totalExpected,
        pacing_pct: rollup.pacingPct,
        under_count: rollup.underCount,
        on_count: rollup.onCount,
        over_count: rollup.overCount,
        computed_at: new Date().toISOString(),
      });
    }
  }

  if (rollupInserts.length > 0) {
    await supabase.from("pacing_region_rollups").insert(rollupInserts);
  }
}

/**
 * Recomputes the single-row campaign-type summary rollup for a view
 * (pacing_view_rollups). The Dashboard reads only this table — it never
 * recalculates budget, spend, or pace-status counts itself.
 */
async function recomputeViewSummaryRollup(supabase: DbClient, viewId: string) {
  const { data: dbRows } = await supabase
    .from("pacing_campaign_rows")
    .select("*")
    .eq("pacing_view_id", viewId)
    .eq("is_active", true);

  const rows: PacingCampaignRow[] = (dbRows ?? []).map(dbRowToDomain);
  const summary = buildViewSummary(rows);

  const campaignSpendPct =
    summary.totalBudget > 0 ? (summary.amountSpent / summary.totalBudget) * 100 : null;

  const { data: lastSync } = await supabase
    .from("pacing_sync_runs")
    .select("finished_at")
    .eq("pacing_view_id", viewId)
    .eq("status", "success")
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  await supabase.from("pacing_view_rollups").upsert(
    {
      pacing_view_id: viewId,
      total_budget: summary.totalBudget,
      amount_spent: summary.amountSpent,
      campaign_spend_pct: campaignSpendPct,
      campaign_count: summary.campaignCount,
      under_count: summary.behindCount,
      on_count: summary.onCount,
      over_count: summary.overCount,
      last_sync_at: lastSync?.finished_at ?? new Date().toISOString(),
      computed_at: new Date().toISOString(),
    },
    { onConflict: "pacing_view_id" }
  );
}

export function dbRowToDomain(row: {
  id: string;
  pacing_view_id: string;
  tactic_id: string;
  external_row_key: string;
  campaign_name_raw: string;
  campaign_type: string;
  region_code: string;
  budget: number;
  amount_spent: number;
  flight_start: string | null;
  flight_end: string | null;
  pacing_pct: number | null;
  pacing_status: string;
  is_active: boolean;
  is_live?: boolean;
}): PacingCampaignRow {
  return {
    id: row.id,
    pacingViewId: row.pacing_view_id,
    tacticId: row.tactic_id,
    externalRowKey: row.external_row_key,
    campaignNameRaw: row.campaign_name_raw,
    campaignType: row.campaign_type,
    regionCode: row.region_code,
    budget: Number(row.budget),
    amountSpent: Number(row.amount_spent),
    flightStart: row.flight_start,
    flightEnd: row.flight_end,
    pacingPct: row.pacing_pct !== null ? Number(row.pacing_pct) : null,
    pacingStatus: row.pacing_status as PacingCampaignRow["pacingStatus"],
    isActive: row.is_active,
    isLive: row.is_live ?? true,
  };
}
