"use server";

import { unstable_noStore as noStore } from "next/cache";

import { requireAdmin, requireUser } from "@/lib/auth";
import { toCaughtActionFailure } from "@/lib/errors/action-result";
import { loadPacingOverview } from "@/lib/pacing/load-overview";
import { loadPacingTacticDetail } from "@/lib/pacing/load-tactic-detail";
import {
  findActivePacingSync,
  formatSyncUserName,
  syncPacingFromGoogleSheets,
  type PacingSyncChangeSummary,
} from "@/lib/pacing-sync/run-sync";
import {
  getPacingConfigSummary,
  isPacingLiveSyncEnabled,
  isPacingSyncConfigured,
} from "@/lib/pacing-sync/config";
import { validatePacingGoogleSheetConnection } from "@/lib/pacing-sync/validate-connection";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";
import { createClient } from "@/lib/supabase/server";
import type { PacingOverviewData, PacingTacticDetailData } from "@/lib/pacing/types";
import { requirePacingViewSlug } from "@/lib/validation/domain";
import { requireTrimmed } from "@/lib/validation/primitives";

export type SyncPacingViewResult =
  | {
      ok: true;
      rowsUpserted: number;
      rowsDeactivated: number;
      warnings: string[];
      changes: PacingSyncChangeSummary;
      finishedAt: string;
      triggeredByName: string | null;
    }
  | {
      ok: false;
      error: string;
      code?: "in_progress" | "not_configured" | "live_sync_disabled";
      inProgressByName?: string | null;
    };

export type ValidatePacingConnectionResult =
  | { ok: true; report: PacingConnectionValidationReport }
  | { ok: false; error: string };

export type PacingLastSyncInfo = {
  finishedAt: string;
  triggeredByName: string | null;
};

export type PacingSyncStatus = {
  configured: boolean;
  liveSyncEnabled: boolean;
  lastSuccess: PacingLastSyncInfo | null;
  inProgress: { startedAt: string; triggeredByName: string | null } | null;
};

export async function getPacingOverview(
  viewSlug: string
): Promise<PacingOverviewData> {
  noStore();
  const slug = requirePacingViewSlug(viewSlug);
  if (!slug.ok) {
    return {
      viewSlug: "",
      viewLabel: "",
      summary: {
        totalBudget: 0,
        amountSpent: 0,
        overallPacingPct: null,
        campaignCount: 0,
        behindCount: 0,
        onCount: 0,
        overCount: 0,
      },
      tactics: [],
      dataAsOf: null,
      isSampleData: false,
    };
  }
  const supabase = await createClient();
  return await loadPacingOverview(supabase, slug.value);
}

export async function getPacingTacticDetail(
  viewSlug: string,
  tacticName: string
): Promise<PacingTacticDetailData | null> {
  noStore();
  const slug = requirePacingViewSlug(viewSlug);
  if (!slug.ok) return null;
  const tactic = requireTrimmed(tacticName, "Tactic");
  if (!tactic.ok) return null;
  const supabase = await createClient();
  return await loadPacingTacticDetail(supabase, slug.value, tactic.value);
}

/** Latest successful sync + whether another sync is currently running. */
export async function getPacingSyncStatus(
  viewSlug: string
): Promise<PacingSyncStatus> {
  noStore();
  const summary = getPacingConfigSummary();
  const slug = requirePacingViewSlug(viewSlug);
  if (!slug.ok) {
    return {
      configured: isPacingSyncConfigured(),
      liveSyncEnabled: summary.liveSyncEnabled,
      lastSuccess: null,
      inProgress: null,
    };
  }
  const supabase = await createClient();

  const { data: view } = await supabase
    .from("pacing_views")
    .select("id")
    .eq("slug", slug.value)
    .maybeSingle();

  let lastSuccess: PacingLastSyncInfo | null = null;
  if (view) {
    const { data: lastRun } = await supabase
      .from("pacing_sync_runs")
      .select("finished_at, triggered_by")
      .eq("pacing_view_id", view.id)
      .eq("status", "success")
      .order("finished_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lastRun?.finished_at) {
      let triggeredByName: string | null = null;
      if (lastRun.triggered_by) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", lastRun.triggered_by)
          .maybeSingle();
        triggeredByName = formatSyncUserName(profile?.full_name ?? null);
      }
      lastSuccess = {
        finishedAt: lastRun.finished_at,
        triggeredByName,
      };
    }
  }

  const active = await findActivePacingSync(supabase);

  return {
    configured: isPacingSyncConfigured(),
    liveSyncEnabled: summary.liveSyncEnabled,
    lastSuccess,
    inProgress: active
      ? {
          startedAt: active.startedAt,
          triggeredByName: active.triggeredByName,
        }
      : null,
  };
}

/** Any authenticated team member can sync when live sync is enabled. */
export async function syncPacingView(
  viewSlug: string
): Promise<SyncPacingViewResult> {
  noStore();
  try {
    const session = await requireUser();
    const slug = requirePacingViewSlug(viewSlug);
    if (!slug.ok) {
      return { ok: false, error: slug.error };
    }
    if (!isPacingSyncConfigured()) {
      return {
        ok: false,
        error:
          "Google Sheets is not configured. Set PACING_SPREADSHEET_ID and credentials (GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_SERVICE_ACCOUNT_JSON).",
        code: "not_configured",
      };
    }
    if (!isPacingLiveSyncEnabled()) {
      return {
        ok: false,
        error:
          "Live sync is disabled. Ask an admin to validate the connection and enable PACING_LIVE_SYNC_ENABLED.",
        code: "live_sync_disabled",
      };
    }

    const supabase = await createClient();
    const { data: view, error: viewErr } = await supabase
      .from("pacing_views")
      .select("id, slug")
      .eq("slug", slug.value)
      .maybeSingle();

    if (viewErr || !view) {
      return {
        ok: false,
        error:
          "Pacing view not found. Run the pacing schema migration in Supabase first.",
      };
    }

    const result = await syncPacingFromGoogleSheets(supabase, view.id, {
      triggeredByUserId: session.userId,
    });

    if (!result.ok) return result;

    return {
      ...result,
      triggeredByName: formatSyncUserName(session.profile.full_name),
    };
  } catch (err) {
    const failure = toCaughtActionFailure(
      err,
      { action: "syncPacingView", viewSlug },
      "Failed to sync pacing data."
    );
    return { ok: false, error: failure.error };
  }
}

export async function getPacingSyncConfigured(): Promise<boolean> {
  return isPacingSyncConfigured();
}

export async function getPacingAdminConfig(): Promise<{
  configured: boolean;
  liveSyncEnabled: boolean;
  credentialSource: string | null;
  spreadsheetId: string | null;
}> {
  const summary = getPacingConfigSummary();
  return {
    configured: isPacingSyncConfigured(),
    liveSyncEnabled: summary.liveSyncEnabled,
    credentialSource: summary.credentialSource,
    spreadsheetId: summary.spreadsheetId,
  };
}

/** Read-only Google Sheet validation — admin setup only, no Supabase writes. */
export async function validatePacingConnection(): Promise<ValidatePacingConnectionResult> {
  noStore();
  try {
    await requireAdmin();
    if (!isPacingSyncConfigured()) {
      return {
        ok: false,
        error:
          "Google Sheets is not configured. Set PACING_SPREADSHEET_ID and credentials before validating.",
      };
    }
    const report = await validatePacingGoogleSheetConnection();
    return { ok: true, report };
  } catch (err) {
    const failure = toCaughtActionFailure(
      err,
      { action: "validatePacingConnection" },
      "Failed to validate Google Sheet."
    );
    return { ok: false, error: failure.error };
  }
}
