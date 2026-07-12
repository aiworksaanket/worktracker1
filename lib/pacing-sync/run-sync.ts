import type { SupabaseClient } from "@supabase/supabase-js";

import {
  enrichCampaignRow,
  expectedSpendToDate,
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

function sheetNameToTacticName(sheetName: string): string | null {
  return PACING_SHEET_TACTICS[sheetName] ?? null;
}

export async function syncPacingFromGoogleSheets(
  supabase: DbClient,
  viewId: string,
  viewSlug: string
): Promise<SyncPacingResult> {
  const warnings: string[] = [];

  const { data: viewMeta, error: viewMetaErr } = await supabase
    .from("pacing_views")
    .select("campaign_type")
    .eq("id", viewId)
    .single();

  if (viewMetaErr || !viewMeta) {
    return { ok: false, error: "Pacing view metadata not found." };
  }

  const { data: syncRun, error: runErr } = await supabase
    .from("pacing_sync_runs")
    .insert({ pacing_view_id: viewId, status: "running" })
    .select("id")
    .single();

  if (runErr || !syncRun) {
    return { ok: false, error: runErr?.message ?? "Failed to start sync run." };
  }

  try {
    const { data: tactics } = await supabase
      .from("tactics")
      .select("id, name")
      .eq("active", true);

    const tacticIdByName = new Map((tactics ?? []).map((t) => [t.name, t.id]));

    const rawRows = await fetchAllTacticSheetRows();
    const seenKeys = new Set<string>();
    let rowsUpserted = 0;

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

      const classified = classifyRowForPacingView(
        viewSlug,
        raw.sheetName,
        raw.campaignName,
        raw.flightStart,
        tacticName,
        viewMeta.campaign_type
      );
      if (!classified) {
        continue;
      }

      const enriched = enrichCampaignRow({
        pacingViewId: viewId,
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

      seenKeys.add(raw.externalRowKey);

      const { error: upsertErr } = await supabase.from("pacing_campaign_rows").upsert(
        {
          pacing_view_id: viewId,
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
        rowsUpserted += 1;
      }
    }

    const { data: existing } = await supabase
      .from("pacing_campaign_rows")
      .select("id, external_row_key")
      .eq("pacing_view_id", viewId)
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

    await recomputeRegionRollups(supabase, viewId, tacticIdByName);

    await supabase
      .from("pacing_sync_runs")
      .update({
        status: "success",
        rows_upserted: rowsUpserted,
        rows_deactivated: rowsDeactivated,
        warnings: warnings.length > 0 ? warnings : null,
        finished_at: new Date().toISOString(),
      })
      .eq("id", syncRun.id);

    return { ok: true, rowsUpserted, rowsDeactivated, warnings };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sync failed.";
    await supabase
      .from("pacing_sync_runs")
      .update({
        status: "error",
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .eq("id", syncRun.id);
    return { ok: false, error: message };
  }
}

async function recomputeRegionRollups(
  supabase: DbClient,
  viewId: string,
  tacticIdByName: Map<string, string>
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
      expectedFn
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
