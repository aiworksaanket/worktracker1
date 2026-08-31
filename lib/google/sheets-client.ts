import "server-only";

import { google } from "googleapis";

import {
  getGoogleCredentialsSource,
  loadGoogleServiceAccountCredentials,
} from "@/lib/pacing-sync/config";

/**
 * Write-capable Google client for the Campaign Status -> Google Sheets sync.
 *
 * Deliberately separate from the pacing client (lib/pacing-sync/google-auth.ts),
 * which stays strictly read-only. This factory requests:
 *   - Sheets read/write  — create + edit the campaign status spreadsheet
 *   - Drive drive.file    — share ONLY files this app created (least privilege)
 *
 * All calls are server-only; credentials never reach the browser.
 */

const SHEETS_WRITE_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";

export type CampaignStatusSyncConfig = {
  credentialSource: "inline_json" | "credentials_file" | null;
  syncEnabled: boolean;
  shareMode: SheetShareMode;
  shareEmails: string[];
};

export type SheetShareMode = "anyone" | "domain" | "emails" | "none";

/**
 * Live sync gate. Mirrors PACING_LIVE_SYNC_ENABLED — keep false until the
 * service account is confirmed to have Sheets write + Drive access.
 */
export function isCampaignStatusSyncEnabled(): boolean {
  return process.env.CAMPAIGN_STATUS_SYNC_ENABLED === "true";
}

/** How newly created spreadsheets are shared with the client. */
export function getSheetShareMode(): SheetShareMode {
  const raw = process.env.CAMPAIGN_STATUS_SHARE_MODE?.trim().toLowerCase();
  if (raw === "anyone" || raw === "domain" || raw === "emails" || raw === "none") {
    return raw;
  }
  // Default: share a view link with a fixed list of client emails when
  // provided, else fall back to "anyone with the link (viewer)".
  return getSheetShareEmails().length > 0 ? "emails" : "anyone";
}

export function getSheetShareEmails(): string[] {
  return (process.env.CAMPAIGN_STATUS_SHARE_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

export function getSheetShareDomain(): string | null {
  return process.env.CAMPAIGN_STATUS_SHARE_DOMAIN?.trim() || null;
}

/**
 * Service-account email (client_email) users must share their sheet with when
 * linking an existing spreadsheet. Loads credentials server-side; returns null
 * when not configured. Never exposes the private key.
 */
export async function getServiceAccountEmail(): Promise<string | null> {
  const credentials = await loadGoogleServiceAccountCredentials();
  const email = credentials?.client_email;
  return typeof email === "string" ? email : null;
}

/** Config summary without loading secrets — safe for diagnostics. */
export function getCampaignStatusSyncConfig(): CampaignStatusSyncConfig {
  return {
    credentialSource: getGoogleCredentialsSource(),
    syncEnabled: isCampaignStatusSyncEnabled(),
    shareMode: getSheetShareMode(),
    shareEmails: getSheetShareEmails(),
  };
}

export type SheetsWriteClient = {
  sheets: ReturnType<typeof google.sheets>;
  drive: ReturnType<typeof google.drive>;
};

/**
 * Build an authenticated Sheets (read/write) + Drive (drive.file) client.
 * Throws a clear, user-safe error when credentials are missing.
 */
export async function getSheetsWriteClient(): Promise<SheetsWriteClient> {
  const credentials = await loadGoogleServiceAccountCredentials();
  if (!credentials) {
    throw new Error(
      "Google credentials are not configured. Set GOOGLE_APPLICATION_CREDENTIALS (local file path) or GOOGLE_SERVICE_ACCOUNT_JSON (inline JSON for Vercel)."
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: [SHEETS_WRITE_SCOPE, DRIVE_FILE_SCOPE],
  });

  return {
    sheets: google.sheets({ version: "v4", auth }),
    drive: google.drive({ version: "v3", auth }),
  };
}
