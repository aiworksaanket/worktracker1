/**
 * CLI: validate Google Sheet connection for Pacing (read-only, no Supabase).
 *
 * Usage:
 *   npm run pacing:validate
 *
 * Requires .env.local with PACING_SPREADSHEET_ID and credentials configured.
 */
async function main() {
  const { validatePacingGoogleSheetConnection } = await import(
    "../lib/pacing-sync/validate-connection"
  );
  const { getPacingConfigSummary } = await import("../lib/pacing-sync/config");

  const summary = getPacingConfigSummary();
  console.log("Pacing config:", summary);

  if (!summary.spreadsheetId || !summary.credentialSource) {
    console.error(
      "\nMissing configuration. Copy .env.local.example to .env.local and set credentials."
    );
    process.exit(1);
  }

  console.log("\nValidating Google Sheet connection (read-only)…\n");
  const report = await validatePacingGoogleSheetConnection();

  console.log(`Spreadsheet: ${report.spreadsheetTitle ?? "(untitled)"}`);
  console.log(`ID: ${report.spreadsheetId}`);
  console.log(`Status: ${report.ok ? "PASSED" : "FAILED"}\n`);

  if (report.errors.length) {
    console.log("Errors:");
    report.errors.forEach((e) => console.log(`  - ${e}`));
    console.log();
  }
  if (report.warnings.length) {
    console.log("Warnings:");
    report.warnings.forEach((w) => console.log(`  - ${w}`));
    console.log();
  }

  for (const sheet of report.worksheets) {
    console.log(`── ${sheet.sheetName} ${sheet.exists ? "✓" : "✗"} ──`);
    if (!sheet.exists) continue;
    console.log(`Header row: ${sheet.headerRowNumber}`);
    console.log(`Headers: ${sheet.headerRow.join(" | ")}`);
    for (const col of sheet.columnMappings) {
      const status = col.found
        ? `ok → "${col.matchedHeader}"`
        : `MISSING (accepts: ${col.acceptedAliases.join(", ")})`;
      console.log(`  ${col.key}${col.required ? " *" : ""}: ${status}`);
    }
    console.log();
  }

  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
