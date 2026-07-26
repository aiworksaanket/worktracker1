import type { SupabaseClient } from "@supabase/supabase-js";

import { failFromDb } from "@/lib/errors/action-result";
import { logServerError } from "@/lib/logging/server-log";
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

/** Abandon "running" syncs older than this (crash / tab closed). */
const STALE_RUNNING_MS = 15 * 60 * 1000;

export type PacingSyncChangeSummary = {
  campaignsUpdated: number;
  budgetsChanged: number;
  spentChanged: number;
  newCampaigns: number;
  removedCampaigns: number;
};

export type SyncPacingResult =
  | {
      ok: true;
      rowsUpserted: number;
      rowsDeactivated: number;
      warnings: string[];
      changes: PacingSyncChangeSummary;
      finishedAt: string;
    }
  | {
      ok: false;
      error: string;
      code?: "in_progress" | "not_configured" | "live_sync_disabled";
      inProgressByName?: string | null;
    };

type ViewMeta = { id: string; slug: string; campaign_type: string };

type ExistingRowSnap = {
  id: string;
  pacing_view_id: string;
  external_row_key: string;
  budget: number;
  amount_spent: number;
  flight_start: string | null;
  flight_end: string | null;
  is_active: boolean;
};

function sheetNameToTacticName(sheetName: string): string | null {
  return PACING_SHEET_TACTICS[sheetName] ?? null;
}

function emptyChanges(): PacingSyncChangeSummary {
  return {
    campaignsUpdated: 0,
    budgetsChanged: 0,
    spentChanged: 0,
    newCampaigns: 0,
    removedCampaigns: 0,
  };
}

export type ActiveSyncInfo = {
  startedAt: string;
  triggeredByName: string | null;
};

/** Returns a non-stale running sync, if any. Marks stale runs as errored. */
export async function findActivePacingSync(
  supabase: DbClient
): Promise<ActiveSyncInfo | null> {
  const { data: running } = await supabase
    .from("pacing_sync_runs")
    .select("id, started_at, triggered_by")
    .eq("status", "running")
    .order("started_at", { ascending: false })
    .limit(20);

  if (!running?.length) return null;

  const now = Date.now();
  let active: (typeof running)[number] | null = null;

  for (const run of running) {
    const age = now - new Date(run.started_at).getTime();
    if (Number.isNaN(age) || age > STALE_RUNNING_MS) {
      await supabase
        .from("pacing_sync_runs")
        .update({
          status: "error",
          error_message: "Sync abandoned (timed out).",
          finished_at: new Date().toISOString(),
        })
        .eq("id", run.id)
        .eq("status", "running");
      continue;
    }
    if (!active) active = run;
  }

  if (!active) return null;

  let triggeredByName: string | null = null;
  if (active.triggered_by) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", active.triggered_by)
      .maybeSingle();
    triggeredByName = formatSyncUserName(profile?.full_name ?? null);
  }

  return { startedAt: active.started_at, triggeredByName };
}

export function formatSyncUserName(fullName: string | null): string | null {
  if (!fullName?.trim()) return null;
  return fullName.trim().split(/\s+/)[0] ?? fullName.trim();
}

/**
 * Syncs the pacing Google Sheet into Supabase for ALL active pacing views in
 * a single pass. The sheet is fetched once; each row's campaign type is
 * detected once (see lib/pacing/view-import.ts → lib/pacing/campaign-type.ts)
 * and routed to the matching view.
 *
 * `triggeredViewId` identifies which view's button was clicked — its counts
 * are returned to the caller, but every active view is refreshed in the same
 * pass so all Pacing pages and the Dashboard stay consistent with one sync.
 */
export async function syncPacingFromGoogleSheets(
  supabase: DbClient,
  triggeredViewId: string,
  options?: { triggeredByUserId?: string | null }
): Promise<SyncPacingResult> {
  const warnings: string[] = [];
  const triggeredByUserId = options?.triggeredByUserId ?? null;

  const active = await findActivePacingSync(supabase);
  if (active) {
    return {
      ok: false,
      error: active.triggeredByName
        ? `Sync in progress by ${active.triggeredByName}…`
        : "Sync in progress…",
      code: "in_progress",
      inProgressByName: active.triggeredByName,
    };
  }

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

  const runIdByViewId = new Map<string, string>();
  for (const view of viewMetas) {
    const { data: syncRun, error: runErr } = await supabase
      .from("pacing_sync_runs")
      .insert({
        pacing_view_id: view.id,
        status: "running",
        triggered_by: triggeredByUserId,
      })
      .select("id")
      .single();
    if (runErr || !syncRun) {
      return failFromDb(
        runErr,
        { action: "syncPacingFromGoogleSheets.startRun", viewSlug: view.slug },
        "Failed to start sync run."
      );
    }
    runIdByViewId.set(view.id, syncRun.id);
  }

  const changesByView = new Map<string, PacingSyncChangeSummary>(
    viewMetas.map((v) => [v.id, emptyChanges()])
  );

  try {
    const { data: tactics } = await supabase
      .from("tactics")
      .select("id, name")
      .eq("active", true);

    const tacticIdByName = new Map((tactics ?? []).map((t) => [t.name, t.id]));

    const { data: existingRows } = await supabase
      .from("pacing_campaign_rows")
      .select(
        "id, pacing_view_id, external_row_key, budget, amount_spent, flight_start, flight_end, is_active"
      )
      .in(
        "pacing_view_id",
        viewMetas.map((v) => v.id)
      );

    const existingByKey = new Map<string, ExistingRowSnap>();
    for (const row of existingRows ?? []) {
      existingByKey.set(row.external_row_key, {
        id: row.id,
        pacing_view_id: row.pacing_view_id,
        external_row_key: row.external_row_key,
        budget: Number(row.budget),
        amount_spent: Number(row.amount_spent),
        flight_start: row.flight_start,
        flight_end: row.flight_end,
        is_active: row.is_active,
      });
    }

    const rawRows = await fetchAllTacticSheetRows();
    const seenKeysByView = new Map<string, Set<string>>(
      viewMetas.map((v) => [v.id, new Set<string>()])
    );
    const upsertedByView = new Map<string, number>(
      viewMetas.map((v) => [v.id, 0])
    );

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

      const prev = existingByKey.get(raw.externalRowKey);
      const viewChanges = changesByView.get(matchedView.id)!;
      if (!prev || !prev.is_active) {
        viewChanges.newCampaigns += 1;
      } else {
        let rowChanged = false;
        if (prev.budget !== enriched.budget) {
          viewChanges.budgetsChanged += 1;
          rowChanged = true;
        }
        if (prev.amount_spent !== enriched.amountSpent) {
          viewChanges.spentChanged += 1;
          rowChanged = true;
        }
        if (
          prev.flight_start !== enriched.flightStart ||
          prev.flight_end !== enriched.flightEnd
        ) {
          rowChanged = true;
        }
        if (rowChanged) viewChanges.campaignsUpdated += 1;
      }

      const { error: upsertErr } = await supabase
        .from("pacing_campaign_rows")
        .upsert(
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
        warnings.push(
          `Upsert failed for ${raw.campaignName}: ${upsertErr.message}`
        );
      } else {
        upsertedByView.set(
          matchedView.id,
          (upsertedByView.get(matchedView.id) ?? 0) + 1
        );
      }
    }

    const deactivatedByView = new Map<string, number>();
    const finishedAt = new Date().toISOString();

    for (const view of viewMetas) {
      const seenKeys = seenKeysByView.get(view.id) ?? new Set<string>();
      const viewChanges = changesByView.get(view.id)!;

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
      viewChanges.removedCampaigns = rowsDeactivated;
      deactivatedByView.set(view.id, rowsDeactivated);

      await recomputeRegionRollups(
        supabase,
        view.id,
        tacticIdByName,
        view.campaign_type
      );
      await recomputeViewSummaryRollup(supabase, view.id, finishedAt);

      const runId = runIdByViewId.get(view.id);
      if (runId) {
        await supabase
          .from("pacing_sync_runs")
          .update({
            status: "success",
            rows_upserted: upsertedByView.get(view.id) ?? 0,
            rows_deactivated: rowsDeactivated,
            warnings: warnings.length > 0 ? warnings : null,
            finished_at: finishedAt,
          })
          .eq("id", runId);
      }
    }

    const triggeredChanges = changesByView.get(triggeredViewId) ?? emptyChanges();

    return {
      ok: true,
      rowsUpserted: upsertedByView.get(triggeredViewId) ?? 0,
      rowsDeactivated: deactivatedByView.get(triggeredViewId) ?? 0,
      warnings,
      changes: triggeredChanges,
      finishedAt,
    };
  } catch (err) {
    const technical =
      err instanceof Error ? err.message : "Sync failed.";
    logServerError(
      "Pacing sync failed",
      { action: "syncPacingFromGoogleSheets", success: false },
      err
    );
    for (const view of viewMetas) {
      const runId = runIdByViewId.get(view.id);
      if (runId) {
        await supabase
          .from("pacing_sync_runs")
          .update({
            status: "error",
            error_message: technical,
            finished_at: new Date().toISOString(),
          })
          .eq("id", runId);
      }
    }
    // Client sees a safe message; full detail is stored on the sync run row.
    return {
      ok: false,
      error: "Pacing sync failed. Please try again or ask an admin to check the connection.",
    };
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
async function recomputeViewSummaryRollup(
  supabase: DbClient,
  viewId: string,
  lastSyncAt: string
) {
  const { data: dbRows } = await supabase
    .from("pacing_campaign_rows")
    .select("*")
    .eq("pacing_view_id", viewId)
    .eq("is_active", true);

  const rows: PacingCampaignRow[] = (dbRows ?? []).map(dbRowToDomain);
  const summary = buildViewSummary(rows);

  const campaignSpendPct =
    summary.totalBudget > 0
      ? (summary.amountSpent / summary.totalBudget) * 100
      : null;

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
      last_sync_at: lastSyncAt,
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
