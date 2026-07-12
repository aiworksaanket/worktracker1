import "server-only";

import { google } from "googleapis";

import {
  getGoogleCredentialsSource,
  getPacingSpreadsheetId,
  loadGoogleServiceAccountCredentials,
} from "@/lib/pacing-sync/config";

const SHEETS_READONLY_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";

export type GoogleAuthDiagnostics = {
  credentialSource: "inline_json" | "credentials_file" | null;
  spreadsheetId: string | null;
};

export function getGoogleAuthDiagnostics(): GoogleAuthDiagnostics {
  return {
    credentialSource: getGoogleCredentialsSource(),
    spreadsheetId: getPacingSpreadsheetId(),
  };
}

/** Build an authenticated Google Sheets API client (read-only). */
export async function getGoogleSheetsClient() {
  const credentials = await loadGoogleServiceAccountCredentials();
  const spreadsheetId = getPacingSpreadsheetId();

  if (!credentials) {
    throw new Error(
      "Google credentials are not configured. Set GOOGLE_APPLICATION_CREDENTIALS (local file path) or GOOGLE_SERVICE_ACCOUNT_JSON (inline JSON for Vercel)."
    );
  }
  if (!spreadsheetId) {
    throw new Error(
      "PACING_SPREADSHEET_ID is not set. Add the spreadsheet ID from your Google Sheet URL."
    );
  }

  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: [SHEETS_READONLY_SCOPE],
  });

  return {
    sheets: google.sheets({ version: "v4", auth }),
    spreadsheetId,
  };
}
