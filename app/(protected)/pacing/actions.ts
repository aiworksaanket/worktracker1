"use server";

import { unstable_noStore as noStore } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { loadPacingOverview } from "@/lib/pacing/load-overview";
import { loadPacingTacticDetail } from "@/lib/pacing/load-tactic-detail";
import { syncPacingFromGoogleSheets } from "@/lib/pacing-sync/run-sync";
import {
  getPacingConfigSummary,
  isPacingLiveSyncEnabled,
  isPacingSyncConfigured,
} from "@/lib/pacing-sync/config";
import { validatePacingGoogleSheetConnection } from "@/lib/pacing-sync/validate-connection";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";
import { createClient } from "@/lib/supabase/server";
import type { PacingOverviewData, PacingTacticDetailData } from "@/lib/pacing/types";

export type SyncPacingViewResult =
  | { ok: true; rowsUpserted: number; rowsDeactivated: number; warnings: string[] }
  | { ok: false; error: string };

export type ValidatePacingConnectionResult =
  | { ok: true; report: PacingConnectionValidationReport }
  | { ok: false; error: string };

export async function getPacingOverview(
  viewSlug: string
): Promise<PacingOverviewData> {
  noStore();
  const supabase = await createClient();
  return await loadPacingOverview(supabase, viewSlug);
}

export async function getPacingTacticDetail(
  viewSlug: string,
  tacticName: string
): Promise<PacingTacticDetailData | null> {
  noStore();
  const supabase = await createClient();
  return await loadPacingTacticDetail(supabase, viewSlug, tacticName);
}

export async function syncPacingView(
  viewSlug: string
): Promise<SyncPacingViewResult> {
  noStore();
  try {
    await requireAdmin();
    if (!isPacingSyncConfigured()) {
      return {
        ok: false,
        error:
          "Google Sheets is not configured. Set PACING_SPREADSHEET_ID and credentials (GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_SERVICE_ACCOUNT_JSON).",
      };
    }
    if (!isPacingLiveSyncEnabled()) {
      return {
        ok: false,
        error:
          "Live sync is disabled. Run Validate Connection first, then set PACING_LIVE_SYNC_ENABLED=true in .env.local.",
      };
    }

    const supabase = await createClient();
    const { data: view, error: viewErr } = await supabase
      .from("pacing_views")
      .select("id, slug")
      .eq("slug", viewSlug)
      .maybeSingle();

    if (viewErr || !view) {
      return {
        ok: false,
        error:
          "Pacing view not found. Run the pacing schema migration in Supabase first.",
      };
    }

    return await syncPacingFromGoogleSheets(supabase, view.id);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync pacing data.";
    return { ok: false, error: message };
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

/** Read-only Google Sheet validation — no Supabase writes. */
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
    const message =
      err instanceof Error ? err.message : "Failed to validate Google Sheet.";
    return { ok: false, error: message };
  }
}
