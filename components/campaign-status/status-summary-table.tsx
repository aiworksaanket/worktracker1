"use client";

import { cn } from "@/lib/utils";
import type { CampaignStatusSummary } from "@/lib/campaign-status/summary";

/**
 * On-page mirror of the Google Sheet "Summary" tab.
 *
 * Pure presentation over {@link CampaignStatusSummary} (built from the already
 * loaded Campaign Status projection). Shows each tactic's first in-market date
 * — MIN(go_live_date) over Live Tracker items — or "Pending" when nothing is
 * live yet. No data is fetched or mutated here.
 */
export function CampaignStatusSummaryTable({
  summary,
  campaignName,
}: {
  summary: CampaignStatusSummary;
  campaignName: string;
}) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <header className="border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">
          Summary
        </h2>
        {campaignName ? (
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {campaignName}
          </p>
        ) : null}
      </header>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <th
                scope="col"
                className="w-16 border-b border-border px-4 py-2.5 text-center font-semibold"
              >
                S. No.
              </th>
              <th
                scope="col"
                className="border-b border-border px-4 py-2.5 text-left font-semibold"
              >
                Tactics
              </th>
              <th
                scope="col"
                className="border-b border-border px-4 py-2.5 text-left font-semibold"
              >
                Assets In-market Timeline
              </th>
            </tr>
          </thead>
          <tbody>
            {summary.rows.map((row) => (
              <tr
                key={`${row.index}-${row.tactic}`}
                className="transition-colors hover:bg-muted/40"
              >
                <td className="border-b border-border/60 px-4 py-2.5 text-center tabular-nums text-muted-foreground">
                  {row.index}
                </td>
                <td className="border-b border-border/60 px-4 py-2.5 font-medium text-foreground">
                  {row.tactic}
                </td>
                <td className="border-b border-border/60 px-4 py-2.5">
                  <span
                    className={cn(
                      "tabular-nums",
                      row.isPending
                        ? "text-muted-foreground"
                        : "font-medium text-foreground"
                    )}
                  >
                    {row.date}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
