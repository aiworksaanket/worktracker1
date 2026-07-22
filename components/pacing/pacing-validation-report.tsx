"use client";

import { APP_NAME } from "@/lib/brand";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";

type Props = {
  report: PacingConnectionValidationReport;
};

export function PacingValidationReport({ report }: Props) {
  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4 text-sm shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold text-foreground">
            Validation {report.ok ? "passed" : "failed"}
          </p>
          <p className="text-xs text-muted-foreground">
            {report.spreadsheetTitle ?? "Spreadsheet"} ·{" "}
            <span className="font-mono">{report.spreadsheetId}</span>
          </p>
        </div>
        <a
          href={report.spreadsheetUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-semibold text-primary hover:underline"
        >
          Open spreadsheet
        </a>
      </div>

      {report.errors.length > 0 && (
        <div className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">
            Errors
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
            {report.errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {report.warnings.length > 0 && (
        <div className="rounded-md border border-border bg-muted/40 px-3 py-2">
          <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Warnings
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-foreground">
            {report.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Import strategy
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Raw fields: Campaign Name, Went Live On, Total Flight (Days), Budget,
          Amount Spent.
        </p>
        <p className="text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">flightEnd</span> is
          calculated as Went Live On + Total Flight (Days) − 1 day — not read
          from the sheet.
        </p>
        <p className="text-xs text-muted-foreground">
          Sheet formula columns (Pacing %, Days Remaining, etc.) are ignored;
          pacing math runs in {APP_NAME}.
        </p>
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          Worksheets
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Required: {report.requiredWorksheets.join(", ")}
        </p>
        <p className="text-xs text-muted-foreground">
          Detected: {report.detectedWorksheets.join(", ") || "(none)"}
        </p>
      </div>

      <div className="space-y-3">
        {report.worksheets.map((sheet) => (
          <div
            key={sheet.sheetName}
            className="rounded-md border border-border px-3 py-2"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-foreground">{sheet.sheetName}</p>
              <span className="text-xs text-muted-foreground">
                {sheet.exists
                  ? `${sheet.dataRowCount} data row(s)`
                  : "Not found"}
              </span>
            </div>

            {sheet.exists && (
              <>
                <p className="mt-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Detected headers
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Row {sheet.headerRowNumber}
                </p>
                <p className="mt-1 font-mono text-xs text-foreground">
                  {sheet.headerRow.length > 0
                    ? sheet.headerRow.join(" | ")
                    : "(empty)"}
                </p>

                <p className="mt-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Column mapping
                </p>
                <ul className="mt-1 space-y-1">
                  {sheet.columnMappings.map((col) => (
                    <li
                      key={col.key}
                      className="grid grid-cols-[7rem_1fr] gap-2 text-xs"
                    >
                      <span className="font-semibold text-foreground">
                        {col.key}
                        {col.required ? " *" : ""}
                      </span>
                      <span className="text-muted-foreground">
                        {col.found ? (
                          <>
                            <span className="text-foreground">
                              {col.matchedHeader}
                            </span>
                            {" · "}
                            ok
                          </>
                        ) : (
                          <>
                            missing · accepts: {col.acceptedAliases.join(", ")}
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
