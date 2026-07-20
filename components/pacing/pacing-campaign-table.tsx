"use client";

import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { PacingStatusBadge } from "@/components/pacing/pacing-status-badge";
import {
  fmtTableCurrency,
  fmtTableCurrencyPrecise,
  fmtTablePct,
} from "@/lib/pacing/campaign-table";
import type { PacingCampaignTableRow } from "@/lib/pacing/types";

/** Shared header base — row height unchanged via py-3. */
const TH_BASE =
  "px-2 py-3 align-bottom text-left text-xs font-semibold tracking-wide text-muted-foreground";

const TH_COMPACT = cn(TH_BASE, "whitespace-nowrap");

/** Wrapped headers for long labels in narrow numeric columns. */
const TH_WRAP = cn(TH_BASE, "max-w-[3.5rem] whitespace-normal leading-tight");

const TD_BASE = "whitespace-nowrap px-2 py-3 text-sm text-foreground";

const TD_NUM = cn(TD_BASE, "tabular-nums text-right");

type Props = {
  campaigns: PacingCampaignTableRow[];
  className?: string;
};

export function PacingCampaignTable({ campaigns, className }: Props) {
  if (campaigns.length === 0) {
    return (
      <EmptyState
        className={className}
        compact
        title="No campaigns for this tactic"
        description="Sync pacing data or pick another tactic to review campaign rows."
      />
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-border bg-card shadow-sm",
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-border bg-card">
              <th className={cn(TH_COMPACT, "w-0 pr-1")}>Campaign Name</th>
              <th className={cn(TH_COMPACT, "w-0")}>Went Live On</th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Total Flight
                <br />
                (Days)
              </th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Days
                <br />
                Completed
              </th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Days
                <br />
                Remaining
              </th>
              <th className={cn(TH_COMPACT, "text-right")}>Budget</th>
              <th className={cn(TH_WRAP, "text-right")}>
                Amount
                <br />
                Spent
              </th>
              <th className={cn(TH_WRAP, "text-right")}>
                Remaining
                <br />
                Budget
              </th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Daily
                <br />
                Cap
              </th>
              <th className={cn(TH_WRAP, "text-right")}>
                Current
                <br />
                Per Day
              </th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Pacing
                <br />
                (%)
              </th>
              <th className={cn(TH_WRAP, "w-0 text-right")}>
                Total Spend
                <br />
                (%)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {campaigns.map((row) => (
              <tr
                key={row.id}
                className="transition-colors hover:bg-muted/40 odd:bg-transparent even:bg-muted/10"
              >
                <td className="whitespace-nowrap px-2 py-3 pr-1 text-sm font-semibold text-primary">
                  {row.regionCode}
                </td>
                <td className={cn(TD_BASE, "w-0")}>{row.wentLiveOn}</td>
                <td className={cn(TD_NUM, "w-0")}>
                  {row.totalFlightDays ?? "—"}
                </td>
                <td className={cn(TD_NUM, "w-0")}>
                  {row.daysCompleted ?? "—"}
                </td>
                <td className={cn(TD_NUM, "w-0")}>
                  {row.daysRemaining ?? "—"}
                </td>
                <td className={TD_NUM}>{fmtTableCurrency(row.budget)}</td>
                <td className={TD_NUM}>{fmtTableCurrency(row.amountSpent)}</td>
                <td className={TD_NUM}>
                  {fmtTableCurrency(row.remainingBudget)}
                </td>
                <td className={cn(TD_NUM, "w-0")}>
                  {fmtTableCurrencyPrecise(row.dailyCap)}
                </td>
                <td className={TD_NUM}>
                  {fmtTableCurrencyPrecise(row.currentPerDay)}
                </td>
                <td className={cn(TD_NUM, "w-0 px-1")}>
                  <PacingStatusBadge
                    pacingPct={row.pacingPct}
                    pacingStatus={row.pacingStatus}
                  />
                </td>
                <td className={cn(TD_NUM, "w-0")}>
                  {fmtTablePct(row.totalSpendPct)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
