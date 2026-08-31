"use server";

import { revalidatePath } from "next/cache";

import { requireAdmin, requireUser } from "@/lib/auth";
import {
  buildCampaignStatusSheet,
  buildCampaignStatusWorkbook,
  type CampaignStatusSheet,
} from "@/lib/campaign-status";
import { computeStructureSignature } from "@/lib/campaign-status/sheet-layout";
import { parseSpreadsheetId } from "@/lib/campaign-status/sheet-naming";
import {
  diffStructures,
  shapeFromProjection,
  type StructureDiff,
} from "@/lib/campaign-status/structure-diff";
import {
  applyStructureSync,
  createCampaignStatusSpreadsheet,
  pushCampaignStatusData,
  readSheetStructureShape,
  verifyCampaignStatusData,
  type CampaignStatusDataVerification,
} from "@/lib/campaign-status/sheet-sync";
import {
  getCampaignStatusSyncConfig,
  getServiceAccountEmail,
  isCampaignStatusSyncEnabled,
} from "@/lib/google/sheets-client";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import {
  failFromDb,
  toCaughtActionFailure,
  type ActionResult,
} from "@/lib/errors/action-result";
import { logServerError, serverLogInfo } from "@/lib/logging/server-log";
import { createClient } from "@/lib/supabase/server";
import { stripAudience } from "@/lib/timeline";
import { DEFAULT_VARIANT } from "@/lib/variants";
import { requireUuid } from "@/lib/validation/primitives";
import type {
  CampaignStatus,
  CampaignStatusSheetRow,
  CampaignStatusSheetSyncStatus,
} from "@/types/database";

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  variant: string | null;
  tactics: { name: string } | { name: string }[] | null;
};

type ItemRow = {
  id: string;
  campaign_structure_id: string;
  status: string;
  go_live_date: string | null;
  nameplate_id: string;
  language_id: string;
};

function relationName(
  value: { name: string } | { name: string }[] | null | undefined
): string | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0]?.name ?? null;
  return value.name ?? null;
}

export type LoadCampaignStatusResult =
  | { ok: true; sheet: CampaignStatusSheet }
  | { ok: false; error: string };

/**
 * Load the Campaign Status sheet model for one campaign (Tracker projection).
 */
export async function loadCampaignStatusSheet(
  campaignId: string
): Promise<LoadCampaignStatusResult> {
  try {
    await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const { data: campaign, error: campErr } = await supabase
      .from("campaigns")
      .select("id, name, campaign_type, status")
      .eq("id", id.value)
      .maybeSingle();

    if (campErr) {
      return failFromDb(
        campErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load campaign status."
      );
    }
    if (!campaign) return { ok: false, error: "Campaign not found." };

    const { data: structures, error: structErr } = await supabase
      .from("campaign_structures")
      .select("id, region_name, tactic_id, variant, tactics(name)")
      .eq("campaign_id", id.value)
      .returns<StructureRow[]>();

    if (structErr) {
      return failFromDb(
        structErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load campaign structures."
      );
    }

    const structureIds = (structures ?? []).map((s) => s.id);
    if (structureIds.length === 0) {
      return {
        ok: true,
        sheet: {
          campaignId: campaign.id,
          campaignName: campaign.name,
          campaignType: campaign.campaign_type,
          readOnly: isCampaignTrackerReadOnly(campaign.status as CampaignStatus),
          tabs: [],
        },
      };
    }

    const [
      { data: structureNameplates, error: npErr },
      { data: rawItems, error: itemErr },
      { data: typeRow },
    ] = await Promise.all([
      supabase
        .from("campaign_structure_nameplates")
        .select("campaign_structure_id, nameplate_id, created_at")
        .in("campaign_structure_id", structureIds)
        .order("created_at", { ascending: true }),
      supabase
        .from("campaign_tracker_items")
        .select(
          "id, campaign_structure_id, status, go_live_date, nameplate_id, language_id"
        )
        .eq("campaign_id", id.value)
        .in("campaign_structure_id", structureIds)
        .returns<ItemRow[]>(),
      supabase
        .from("campaign_types")
        .select("id")
        .eq("name", campaign.campaign_type)
        .maybeSingle(),
    ]);

    if (npErr) {
      return failFromDb(
        npErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load nameplates."
      );
    }
    if (itemErr) {
      return failFromDb(
        itemErr,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load tracker items."
      );
    }

    // Resolve names by id (same pattern as Tracker) so cells keep real itemIds
    // even when PostgREST nested embeds are unavailable.
    const nameplateIds = [
      ...new Set([
        ...(structureNameplates ?? []).map((r) => r.nameplate_id),
        ...(rawItems ?? []).map((r) => r.nameplate_id),
      ]),
    ];
    const languageIds = [
      ...new Set((rawItems ?? []).map((r) => r.language_id)),
    ];

    const nameplateNameById = new Map<string, string>();
    const languageCodeById = new Map<string, string>();

    const [npLookup, langLookup] = await Promise.all([
      nameplateIds.length > 0
        ? supabase.from("nameplates").select("id, name").in("id", nameplateIds)
        : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
      languageIds.length > 0
        ? supabase.from("languages").select("id, code").in("id", languageIds)
        : Promise.resolve({ data: [] as { id: string; code: string }[], error: null }),
    ]);

    if (npLookup.error) {
      return failFromDb(
        npLookup.error,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load nameplates."
      );
    }
    if (langLookup.error) {
      return failFromDb(
        langLookup.error,
        { action: "loadCampaignStatusSheet", campaignId: id.value },
        "Failed to load languages."
      );
    }

    for (const np of npLookup.data ?? []) {
      nameplateNameById.set(np.id, stripAudience(np.name));
    }
    for (const lang of langLookup.data ?? []) {
      languageCodeById.set(lang.id, lang.code);
    }

    const nameplateOrderByStructure = new Map<string, string[]>();
    for (const row of structureNameplates ?? []) {
      const name = nameplateNameById.get(row.nameplate_id);
      if (!name) continue;
      if (!nameplateOrderByStructure.has(row.campaign_structure_id)) {
        nameplateOrderByStructure.set(row.campaign_structure_id, []);
      }
      const list = nameplateOrderByStructure.get(row.campaign_structure_id)!;
      if (!list.includes(name)) list.push(name);
    }

    const regionParents: Record<string, string | null> = {};
    if (typeRow?.id) {
      const { data: regions } = await supabase
        .from("campaign_type_regions")
        .select("region_name, parent_region_name")
        .eq("campaign_type_id", typeRow.id);
      for (const r of regions ?? []) {
        regionParents[r.region_name] = r.parent_region_name;
      }
    }

    const sheet = buildCampaignStatusSheet({
      campaignId: campaign.id,
      campaignName: campaign.name,
      campaignType: campaign.campaign_type,
      campaignStatus: campaign.status as CampaignStatus,
      structures: (structures ?? []).map((s) => ({
        id: s.id,
        region_name: s.region_name,
        tactic_id: s.tactic_id,
        tacticName: relationName(s.tactics) ?? s.tactic_id,
        variant: s.variant ?? DEFAULT_VARIANT,
      })),
      items: (rawItems ?? []).map((it) => ({
        id: it.id,
        campaign_structure_id: it.campaign_structure_id,
        status: (["pending", "approval_pending", "live"].includes(it.status)
          ? it.status
          : "pending") as "pending" | "approval_pending" | "live",
        go_live_date: it.go_live_date,
        nameplateName: nameplateNameById.get(it.nameplate_id) ?? "—",
        languageCode: languageCodeById.get(it.language_id) ?? "—",
      })),
      regionParents,
      nameplateOrderByStructure,
    });

    return { ok: true, sheet };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "loadCampaignStatusSheet", campaignId },
      "Failed to load campaign status."
    );
  }
}

/**
 * Cell edits are disabled on Campaign Status — change dates in Tracker.
 * Kept as a rejected stub so any stale client call fails safely.
 */
export async function updateCampaignStatusCell(
  _campaignId: string,
  _itemIds: string[],
  _date: string | null
): Promise<ActionResult> {
  return {
    ok: false,
    error: "Campaign Status is read-only. Change dates in Tracker.",
  };
}

export type ExportCampaignStatusResult =
  | {
      ok: true;
      fileBase64: string;
      fileName: string;
      mimeType: string;
    }
  | { ok: false; error: string };

/** Build and return an Excel workbook for the campaign status sheet. */
export async function exportCampaignStatusExcel(
  campaignId: string
): Promise<ExportCampaignStatusResult> {
  try {
    const loaded = await loadCampaignStatusSheet(campaignId);
    if (!loaded.ok) return loaded;

    const buffer = await buildCampaignStatusWorkbook(loaded.sheet);
    const safeName = loaded.sheet.campaignName
      .replace(/[^\w\- ]+/g, "")
      .trim()
      .replace(/\s+/g, "_")
      .slice(0, 60);
    const fileName = `${safeName || "Campaign"}_Status.xlsx`;

    return {
      ok: true,
      fileBase64: buffer.toString("base64"),
      fileName,
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "exportCampaignStatusExcel", campaignId },
      "Failed to export Excel."
    );
  }
}

// ===========================================================================
// Google Sheets sync
//
// Source-of-truth model: Campaign Builder = structure, Tracker = status/dates,
// Campaign Status = read-only projection, Google Sheet = synchronized OUTPUT.
// Tracker and Sheet sync are independent concerns: a Sheets failure NEVER rolls
// back Tracker. All Google calls are server-side only.
// ===========================================================================

/** Client-facing sync state for the Campaign Status "Google Sheet" panel. */
export type CampaignStatusSyncState = {
  /** Credentials present AND CAMPAIGN_STATUS_SYNC_ENABLED=true. */
  configured: boolean;
  syncEnabled: boolean;
  /** A spreadsheet has been created + mapped for this campaign. */
  linked: boolean;
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  lastSyncStatus: CampaignStatusSheetSyncStatus;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
  /** Current Builder structure matches what the sheet was last built for. */
  structureMatches: boolean;
};

export type CampaignStatusSyncResult =
  | { ok: true; state: CampaignStatusSyncState }
  | { ok: false; error: string };

function emptyState(configured: boolean): CampaignStatusSyncState {
  return {
    configured,
    syncEnabled: isCampaignStatusSyncEnabled(),
    linked: false,
    spreadsheetId: null,
    spreadsheetUrl: null,
    lastSyncStatus: "never",
    lastSyncedAt: null,
    lastSyncError: null,
    structureMatches: true,
  };
}

function stateFromRow(
  row: CampaignStatusSheetRow,
  structureMatches: boolean
): CampaignStatusSyncState {
  const config = getCampaignStatusSyncConfig();
  return {
    configured: Boolean(config.credentialSource) && config.syncEnabled,
    syncEnabled: config.syncEnabled,
    linked: true,
    spreadsheetId: row.spreadsheet_id,
    spreadsheetUrl: row.spreadsheet_url,
    lastSyncStatus: row.last_sync_status,
    lastSyncedAt: row.last_synced_at,
    lastSyncError: row.last_sync_error,
    structureMatches,
  };
}

const SHEET_ROW_COLUMNS =
  "id, campaign_id, spreadsheet_id, spreadsheet_url, structure_signature, last_synced_at, last_sync_status, last_sync_error, created_by, created_at, updated_at";

/** Sentinel signature stored when a linked sheet has an unrecognized structure. */
const NEEDS_STRUCTURE_REVIEW = "__needs_structure_review__";

async function fetchSheetRow(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaignId: string
): Promise<CampaignStatusSheetRow | null> {
  const { data } = await supabase
    .from("campaign_status_sheets")
    .select(SHEET_ROW_COLUMNS)
    .eq("campaign_id", campaignId)
    .maybeSingle();
  return (data as CampaignStatusSheetRow | null) ?? null;
}

/** Read-only sync state for the panel (no Google calls). */
export async function getCampaignStatusSyncState(
  campaignId: string
): Promise<CampaignStatusSyncResult> {
  try {
    await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const config = getCampaignStatusSyncConfig();
    const configured = Boolean(config.credentialSource) && config.syncEnabled;

    const supabase = await createClient();
    const row = await fetchSheetRow(supabase, id.value);
    if (!row) return { ok: true, state: emptyState(configured) };

    // Structure drift check (cheap — rebuilds the projection, no Google call).
    const loaded = await loadCampaignStatusSheet(id.value);
    const matches =
      loaded.ok && row.structure_signature != null
        ? computeStructureSignature(loaded.sheet) === row.structure_signature
        : true;

    return { ok: true, state: stateFromRow(row, matches) };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "getCampaignStatusSyncState", campaignId },
      "Failed to load sync state."
    );
  }
}

async function updateSyncState(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaignId: string,
  patch: {
    last_sync_status: CampaignStatusSheetSyncStatus;
    last_sync_error?: string | null;
    last_synced_at?: string | null;
    structure_signature?: string;
  }
): Promise<void> {
  await supabase
    .from("campaign_status_sheets")
    .update(patch)
    .eq("campaign_id", campaignId);
}

/**
 * Create + populate a new Google Sheet for the campaign (admin). Reuses the
 * sheet if one already exists (never duplicates).
 */
export async function createCampaignStatusSheet(
  campaignId: string
): Promise<CampaignStatusSyncResult> {
  try {
    const { userId } = await requireAdmin();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (!isCampaignStatusSyncEnabled()) {
      return { ok: false, error: "Google Sheet sync is disabled." };
    }
    const config = getCampaignStatusSyncConfig();
    if (!config.credentialSource) {
      return { ok: false, error: "Google credentials are not configured." };
    }

    const supabase = await createClient();

    // Reuse if already linked.
    const existing = await fetchSheetRow(supabase, id.value);
    if (existing) {
      const loaded = await loadCampaignStatusSheet(id.value);
      const matches =
        loaded.ok && existing.structure_signature != null
          ? computeStructureSignature(loaded.sheet) === existing.structure_signature
          : true;
      return { ok: true, state: stateFromRow(existing, matches) };
    }

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    if (loaded.sheet.tabs.length === 0) {
      return {
        ok: false,
        error: "Generate structures in Campaign Builder before creating a sheet.",
      };
    }

    const created = await createCampaignStatusSpreadsheet(
      loaded.sheet.campaignName,
      loaded.sheet
    );

    const { data: inserted, error: insertErr } = await supabase
      .from("campaign_status_sheets")
      .insert({
        campaign_id: id.value,
        spreadsheet_id: created.spreadsheetId,
        spreadsheet_url: created.spreadsheetUrl,
        structure_signature: created.structureSignature,
        last_sync_status: "success",
        last_synced_at: new Date().toISOString(),
        last_sync_error: null,
        created_by: userId,
      })
      .select(SHEET_ROW_COLUMNS)
      .single<CampaignStatusSheetRow>();

    if (insertErr || !inserted) {
      return failFromDb(
        insertErr,
        { action: "createCampaignStatusSheet", campaignId: id.value },
        "Sheet created, but saving the link failed. Please retry."
      );
    }

    serverLogInfo("Campaign status sheet created", {
      action: "createCampaignStatusSheet",
      userId,
      campaignId: id.value,
      meta: {
        spreadsheetId: created.spreadsheetId,
        shareWarning: created.shareWarning,
      },
    });

    revalidatePath("/campaign-status");
    const state = stateFromRow(inserted, true);
    return created.shareWarning
      ? { ok: true, state: { ...state, lastSyncError: created.shareWarning } }
      : { ok: true, state };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "createCampaignStatusSheet", campaignId },
      "Failed to create Google Sheet."
    );
  }
}

/**
 * The service-account email a user must share their sheet with (as Editor)
 * before linking it. For the manual "link existing sheet" testing flow.
 */
export async function getCampaignStatusServiceAccountEmail(): Promise<
  { ok: true; email: string | null } | { ok: false; error: string }
> {
  try {
    await requireUser();
    return { ok: true, email: await getServiceAccountEmail() };
  } catch (error) {
    return toCaughtActionFailure(error, {
      action: "getCampaignStatusServiceAccountEmail",
      campaignId: null,
    });
  }
}

/**
 * Link an EXISTING Google Sheet by URL/ID (admin, testing flow).
 *
 * The service account must already have edit access to the sheet (share it with
 * the account's email as Editor). Behavior:
 *   - empty sheet         → build the full structure
 *   - matching structure  → verify + push current status data
 *   - different structure → link but flag for a Structure mismatch review
 *
 * This avoids needing the Drive API / auto-create while validating the sync.
 */
export async function linkCampaignStatusSheet(
  campaignId: string,
  spreadsheetInput: string
): Promise<CampaignStatusSyncResult> {
  try {
    const { userId } = await requireAdmin();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (!isCampaignStatusSyncEnabled()) {
      return { ok: false, error: "Google Sheet sync is disabled." };
    }
    const config = getCampaignStatusSyncConfig();
    if (!config.credentialSource) {
      return { ok: false, error: "Google credentials are not configured." };
    }

    const spreadsheetId = parseSpreadsheetId(spreadsheetInput);
    if (!spreadsheetId) {
      return { ok: false, error: "Enter a valid Google Sheet link or ID." };
    }

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };
    if (loaded.sheet.tabs.length === 0) {
      return {
        ok: false,
        error: "Generate structures in Campaign Builder before linking a sheet.",
      };
    }

    // Access check + read the sheet's current structure.
    let sheetShape;
    try {
      sheetShape = await readSheetStructureShape(spreadsheetId);
    } catch (accessError) {
      const email = await getServiceAccountEmail();
      logServerError(
        "Link sheet access failed",
        {
          action: "linkCampaignStatusSheet",
          userId,
          campaignId: id.value,
          meta: { spreadsheetId },
        },
        accessError
      );
      return {
        ok: false,
        error: email
          ? `Can't access that sheet. Share it with ${email} as Editor, and make sure the Google Sheets API is enabled.`
          : "Can't access that sheet. Share it with the service account (Editor).",
      };
    }

    const currentSig = computeStructureSignature(loaded.sheet);
    const diff = diffStructures(shapeFromProjection(loaded.sheet), sheetShape);

    let structureSignature = NEEDS_STRUCTURE_REVIEW;
    let lastStatus: CampaignStatusSheetSyncStatus = "success";
    let syncError: string | null = null;

    try {
      if (sheetShape.entries.length === 0) {
        const res = await applyStructureSync(spreadsheetId, loaded.sheet);
        structureSignature = res.structureSignature;
      } else if (diff.matches) {
        await pushCampaignStatusData(spreadsheetId, loaded.sheet);
        structureSignature = currentSig;
      } else {
        // Sheet already has a different structure — link but require review.
        structureSignature = NEEDS_STRUCTURE_REVIEW;
        lastStatus = "never";
      }
    } catch (writeError) {
      lastStatus = "failed";
      syncError = "Linked, but writing to the sheet failed. Retry from Campaign Status.";
      logServerError(
        "Link sheet write failed",
        {
          action: "linkCampaignStatusSheet",
          userId,
          campaignId: id.value,
          meta: { spreadsheetId },
        },
        writeError
      );
    }

    const payload = {
      campaign_id: id.value,
      spreadsheet_id: spreadsheetId,
      spreadsheet_url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
      structure_signature: structureSignature,
      last_sync_status: lastStatus,
      last_synced_at: lastStatus === "success" ? new Date().toISOString() : null,
      last_sync_error: syncError,
      created_by: userId,
    };

    const supabase = await createClient();
    const existing = await fetchSheetRow(supabase, id.value);
    const query = existing
      ? supabase
          .from("campaign_status_sheets")
          .update(payload)
          .eq("campaign_id", id.value)
      : supabase.from("campaign_status_sheets").insert(payload);
    const { data: row, error: writeErr } = await query
      .select(SHEET_ROW_COLUMNS)
      .single<CampaignStatusSheetRow>();

    if (writeErr || !row) {
      return failFromDb(
        writeErr,
        { action: "linkCampaignStatusSheet", campaignId: id.value },
        "Couldn't save the sheet link. Please retry."
      );
    }

    serverLogInfo("Campaign status sheet linked", {
      action: "linkCampaignStatusSheet",
      userId,
      campaignId: id.value,
      meta: { spreadsheetId, lastStatus },
    });

    revalidatePath("/campaign-status");
    return { ok: true, state: stateFromRow(row, structureSignature === currentSig) };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "linkCampaignStatusSheet", campaignId },
      "Failed to link Google Sheet."
    );
  }
}

/**
 * Data-only sync (any authenticated user). Pushes current status/dates to the
 * existing sheet in one batched call. Returns ok:true with linked:false when no
 * sheet exists (used by the best-effort Tracker post-save hook — a no-op then).
 */
export async function syncCampaignStatusSheet(
  campaignId: string
): Promise<CampaignStatusSyncResult> {
  try {
    const { userId } = await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const config = getCampaignStatusSyncConfig();
    const configured = Boolean(config.credentialSource) && config.syncEnabled;

    const supabase = await createClient();
    const row = await fetchSheetRow(supabase, id.value);
    if (!row) return { ok: true, state: emptyState(configured) };

    if (!isCampaignStatusSyncEnabled()) {
      return { ok: true, state: stateFromRow(row, true) };
    }

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };

    const currentSig = computeStructureSignature(loaded.sheet);
    if (row.structure_signature != null && row.structure_signature !== currentSig) {
      // Structure drifted — do not push blindly; require review.
      return { ok: true, state: stateFromRow(row, false) };
    }

    try {
      await pushCampaignStatusData(row.spreadsheet_id, loaded.sheet);
      const now = new Date().toISOString();
      await updateSyncState(supabase, id.value, {
        last_sync_status: "success",
        last_sync_error: null,
        last_synced_at: now,
        structure_signature: currentSig,
      });
      serverLogInfo("Campaign status sheet synced", {
        action: "syncCampaignStatusSheet",
        userId,
        campaignId: id.value,
        meta: { spreadsheetId: row.spreadsheet_id },
      });
      revalidatePath("/campaign-status");
      return {
        ok: true,
        state: {
          ...stateFromRow(row, true),
          lastSyncStatus: "success",
          lastSyncedAt: now,
          lastSyncError: null,
        },
      };
    } catch (syncError) {
      const message =
        "Google Sheet sync failed. Your data is safe — retry from Campaign Status.";
      await updateSyncState(supabase, id.value, {
        last_sync_status: "failed",
        last_sync_error: message,
      });
      logServerError(
        "Campaign status sheet sync failed",
        {
          action: "syncCampaignStatusSheet",
          userId,
          campaignId: id.value,
          meta: { spreadsheetId: row.spreadsheet_id },
        },
        syncError
      );
      revalidatePath("/campaign-status");
      return {
        ok: true,
        state: {
          ...stateFromRow(row, true),
          lastSyncStatus: "failed",
          lastSyncError: message,
        },
      };
    }
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "syncCampaignStatusSheet", campaignId },
      "Failed to sync Google Sheet."
    );
  }
}

export type CampaignStatusStructureDiffResult =
  | { ok: true; diff: StructureDiff }
  | { ok: false; error: string };

/** Compare Campaign Builder structure vs the live sheet (read-only). */
export async function getCampaignStatusStructureDiff(
  campaignId: string
): Promise<CampaignStatusStructureDiffResult> {
  try {
    await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const row = await fetchSheetRow(supabase, id.value);
    if (!row) return { ok: false, error: "No Google Sheet linked yet." };

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };

    const sheetShape = await readSheetStructureShape(row.spreadsheet_id);
    const builderShape = shapeFromProjection(loaded.sheet);
    return { ok: true, diff: diffStructures(builderShape, sheetShape) };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "getCampaignStatusStructureDiff", campaignId },
      "Failed to compare structure."
    );
  }
}

/**
 * Apply a structural update to the sheet (admin, explicit). Additive and
 * non-destructive: adds missing worksheets and refreshes the app-owned grid;
 * never deletes unexpected worksheets or client cells.
 */
export async function applyCampaignStatusStructureSync(
  campaignId: string
): Promise<CampaignStatusSyncResult> {
  try {
    const { userId } = await requireAdmin();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    if (!isCampaignStatusSyncEnabled()) {
      return { ok: false, error: "Google Sheet sync is disabled." };
    }

    const supabase = await createClient();
    const row = await fetchSheetRow(supabase, id.value);
    if (!row) return { ok: false, error: "No Google Sheet linked yet." };

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };

    const { structureSignature } = await applyStructureSync(
      row.spreadsheet_id,
      loaded.sheet
    );
    const now = new Date().toISOString();
    await updateSyncState(supabase, id.value, {
      last_sync_status: "success",
      last_sync_error: null,
      last_synced_at: now,
      structure_signature: structureSignature,
    });

    serverLogInfo("Campaign status structure synced", {
      action: "applyCampaignStatusStructureSync",
      userId,
      campaignId: id.value,
      meta: { spreadsheetId: row.spreadsheet_id },
    });

    revalidatePath("/campaign-status");
    return {
      ok: true,
      state: {
        ...stateFromRow(row, true),
        lastSyncStatus: "success",
        lastSyncedAt: now,
        lastSyncError: null,
      },
    };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "applyCampaignStatusStructureSync", campaignId },
      "Failed to sync structure."
    );
  }
}

/**
 * Unlink the Google Sheet from a campaign (admin). Removes the mapping row so a
 * different sheet can be linked. Does NOT delete or modify the Google Sheet
 * itself — it just detaches it from WorkTracker.
 */
export async function unlinkCampaignStatusSheet(
  campaignId: string
): Promise<CampaignStatusSyncResult> {
  try {
    const { userId } = await requireAdmin();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const { error } = await supabase
      .from("campaign_status_sheets")
      .delete()
      .eq("campaign_id", id.value);

    if (error) {
      return failFromDb(
        error,
        { action: "unlinkCampaignStatusSheet", campaignId: id.value },
        "Couldn't unlink the sheet. Please retry."
      );
    }

    serverLogInfo("Campaign status sheet unlinked", {
      action: "unlinkCampaignStatusSheet",
      userId,
      campaignId: id.value,
    });

    revalidatePath("/campaign-status");
    const config = getCampaignStatusSyncConfig();
    return {
      ok: true,
      state: emptyState(Boolean(config.credentialSource) && config.syncEnabled),
    };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "unlinkCampaignStatusSheet", campaignId },
      "Failed to unlink the Google Sheet."
    );
  }
}

export type CampaignStatusVerifyResult =
  | { ok: true; verification: CampaignStatusDataVerification }
  | { ok: false; error: string };

/**
 * Verify the linked Google Sheet matches WorkTracker cell-for-cell (read-only).
 * Reports any cells where the sheet differs from the platform (e.g. a date the
 * client edited, or a status not yet synced).
 */
export async function verifyCampaignStatusSheet(
  campaignId: string
): Promise<CampaignStatusVerifyResult> {
  try {
    await requireUser();
    const id = requireUuid(campaignId, "campaign");
    if (!id.ok) return { ok: false, error: id.error };

    const supabase = await createClient();
    const row = await fetchSheetRow(supabase, id.value);
    if (!row) return { ok: false, error: "No Google Sheet linked yet." };

    const loaded = await loadCampaignStatusSheet(id.value);
    if (!loaded.ok) return { ok: false, error: loaded.error };

    const verification = await verifyCampaignStatusData(
      row.spreadsheet_id,
      loaded.sheet
    );
    return { ok: true, verification };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "verifyCampaignStatusSheet", campaignId },
      "Failed to verify the Google Sheet."
    );
  }
}
