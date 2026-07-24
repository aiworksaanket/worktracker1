"use client";

import type { ReactNode } from "react";
import { CalendarDays, ChartLine, CircleDollarSign } from "lucide-react";

import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { PacingStatusBadge } from "@/components/pacing/pacing-status-badge";
import {
  fmtTableCurrency,
  fmtTableCurrencyPrecise,
  fmtTablePct,
} from "@/lib/pacing/campaign-table";
import { fmtPct1 } from "@/lib/pacing/calculate";
import type { PacingCampaignTableRow } from "@/lib/pacing/types";

type Props = {
  campaigns: PacingCampaignTableRow[];
  className?: string;
};

/** Neutral gray progress — visual context only; never status-colored. */
function NeutralProgress({
  value,
  max,
  label,
}: {
  value: number | null;
  max: number | null;
  label: string;
}) {
  const safeMax = max !== null && max > 0 ? max : 0;
  const safeValue = value !== null ? Math.max(0, value) : 0;
  const pct = safeMax > 0 ? Math.min(100, (safeValue / safeMax) * 100) : 0;

  return (
    <div className="mt-3 w-full min-w-[9rem]">
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className="h-full rounded-full bg-foreground/25 transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="mt-1.5 text-center text-[11px] font-medium tabular-nums text-muted-foreground">
        {label}
      </p>
    </div>
  );
}

function MetricStack({
  value,
  label,
  align = "center",
}: {
  value: ReactNode;
  label: string;
  align?: "left" | "center" | "right";
}) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5",
        align === "center" && "items-center text-center",
        align === "right" && "items-end text-right",
        align === "left" && "items-start text-left"
      )}
    >
      <div className="text-sm font-semibold tabular-nums tracking-tight text-foreground">
        {value}
      </div>
      <div className="text-[11px] font-medium text-muted-foreground">{label}</div>
    </div>
  );
}

function TotalSpendBadge({
  totalSpendPct,
  className,
}: {
  totalSpendPct: number | null;
  className?: string;
}) {
  // Soft blue for typical spend; soft red only when spend is notably low.
  const tone =
    totalSpendPct === null
      ? "bg-muted text-muted-foreground"
      : totalSpendPct < 60
        ? "bg-status-under/20 text-foreground"
        : "bg-status-over/20 text-foreground";

  return (
    <span
      className={cn(
        "inline-flex min-w-[3.25rem] items-center justify-center rounded-md px-2 py-1 text-xs font-semibold tabular-nums",
        tone,
        className
      )}
    >
      {fmtTablePct(totalSpendPct)}
    </span>
  );
}

function GroupHeader({
  icon: Icon,
  label,
  className,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  className?: string;
}) {
  return (
    <th
      className={cn(
        "border-b border-border bg-card px-4 py-3 text-left",
        className
      )}
    >
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        <Icon className="size-3.5 shrink-0 opacity-70" strokeWidth={2} />
        {label}
      </span>
    </th>
  );
}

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
        "overflow-hidden rounded-xl border border-border/80 bg-card shadow-sm",
        className
      )}
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[960px] border-collapse text-left">
          <thead>
            <tr className="sticky top-0 z-10">
              <th className="border-b border-border bg-card px-5 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Campaign
              </th>
              <th className="border-b border-border bg-card px-4 py-3.5 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Went Live On
              </th>
              <GroupHeader
                icon={CalendarDays}
                label="Timeline"
                className="border-l border-border/70"
              />
              <GroupHeader
                icon={CircleDollarSign}
                label="Budget"
                className="border-l border-border/70"
              />
              <GroupHeader
                icon={ChartLine}
                label="Performance"
                className="border-l border-border/70"
              />
            </tr>
          </thead>
          <tbody>
            {campaigns.map((row, index) => {
              const flight = row.totalFlightDays;
              const done = row.daysCompleted;
              const budgetUsedLabel =
                row.totalSpendPct !== null
                  ? `${fmtPct1(row.totalSpendPct)}% of Budget Used`
                  : "— of Budget Used";
              const daysLabel =
                done !== null && flight !== null
                  ? `${done} / ${flight} Days`
                  : "— Days";

              return (
                <tr
                  key={row.id}
                  className={cn(
                    "border-b border-border/70 last:border-b-0 transition-colors duration-150 hover:bg-muted/30",
                    index % 2 === 1 && "bg-muted/10"
                  )}
                >
                  {/* Campaign */}
                  <td className="px-5 py-5 align-middle">
                    <span className="text-base font-bold tracking-tight text-foreground">
                      {row.regionCode}
                    </span>
                  </td>

                  {/* Went Live On */}
                  <td className="px-4 py-5 align-middle">
                    <span className="inline-flex items-center gap-1.5 text-sm font-medium tabular-nums text-foreground">
                      <CalendarDays
                        className="size-3.5 shrink-0 text-muted-foreground"
                        strokeWidth={1.75}
                        aria-hidden
                      />
                      {row.wentLiveOn}
                    </span>
                  </td>

                  {/* Timeline group */}
                  <td className="border-l border-border/70 px-4 py-5 align-middle">
                    <div className="flex flex-col">
                      <div className="flex items-start justify-between gap-4">
                        <MetricStack
                          value={row.totalFlightDays ?? "—"}
                          label="Flight (Days)"
                        />
                        <MetricStack
                          value={row.daysCompleted ?? "—"}
                          label="Done (Days)"
                        />
                        <MetricStack
                          value={row.daysRemaining ?? "—"}
                          label="Left (Days)"
                        />
                      </div>
                      <NeutralProgress
                        value={done}
                        max={flight}
                        label={daysLabel}
                      />
                    </div>
                  </td>

                  {/* Budget group */}
                  <td className="border-l border-border/70 px-4 py-5 align-middle">
                    <div className="flex flex-col">
                      <div className="flex items-start justify-between gap-4">
                        <MetricStack
                          value={fmtTableCurrency(row.budget)}
                          label="Budget"
                        />
                        <MetricStack
                          value={fmtTableCurrency(row.amountSpent)}
                          label="Spent"
                        />
                        <MetricStack
                          value={fmtTableCurrency(row.remainingBudget)}
                          label="Remaining"
                        />
                      </div>
                      <NeutralProgress
                        value={row.amountSpent}
                        max={row.budget > 0 ? row.budget : null}
                        label={budgetUsedLabel}
                      />
                    </div>
                  </td>

                  {/* Performance group */}
                  <td className="border-l border-border/70 px-4 py-5 align-middle">
                    <div className="flex items-center justify-between gap-4">
                      <MetricStack
                        value={fmtTableCurrencyPrecise(row.dailyCap)}
                        label="Daily Cap"
                      />
                      <MetricStack
                        value={fmtTableCurrencyPrecise(row.currentPerDay)}
                        label="Current / Day"
                      />
                      <div className="flex flex-col items-center gap-1">
                        <PacingStatusBadge
                          pacingPct={row.pacingPct}
                          pacingStatus={row.pacingStatus}
                          className="min-w-[3.5rem] rounded-md px-2.5 py-1"
                        />
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Pacing (%)
                        </span>
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <TotalSpendBadge totalSpendPct={row.totalSpendPct} />
                        <span className="text-[11px] font-medium text-muted-foreground">
                          Total Spend (%)
                        </span>
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border/80 bg-card px-5 py-3">
        <p className="text-xs font-medium text-muted-foreground">
          Showing {campaigns.length} of {campaigns.length} campaign
          {campaigns.length === 1 ? "" : "s"}
        </p>
      </div>
    </div>
  );
}
