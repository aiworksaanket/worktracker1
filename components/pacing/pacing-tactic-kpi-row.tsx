"use client";

import { cn } from "@/lib/utils";
import {
  fmtCurrency,
  fmtPct1,
  overallPacingLabel,
} from "@/lib/pacing/calculate";
import type { PacingViewSummary } from "@/lib/pacing/types";
import { PACING_ON_MAX, PACING_UNDER_MAX } from "@/lib/pacing/status";

const KPI_CARD =
  "flex min-h-[5.5rem] flex-col justify-between rounded-lg border border-border bg-card p-4 shadow-sm";

const KPI_CARD_EMPHASIS =
  "flex min-h-[5.5rem] flex-col justify-between rounded-lg border border-primary/25 bg-primary/[0.04] p-4 shadow-sm ring-1 ring-primary/10";

type Props = {
  summary: PacingViewSummary;
  className?: string;
};

/** KPI row for tactic detail pages — column order matches the Phase 1 spec. */
export function PacingTacticKpiRow({ summary, className }: Props) {
  const spentPct =
    summary.totalBudget > 0
      ? (summary.amountSpent / summary.totalBudget) * 100
      : 0;

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6 lg:gap-4",
        className
      )}
    >
      <div className={KPI_CARD}>
        <KpiLabel>Total Campaigns</KpiLabel>
        <KpiValue>{summary.campaignCount}</KpiValue>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Total Budget</KpiLabel>
        <KpiValue>{fmtCurrency(summary.totalBudget)}</KpiValue>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Amount Spent</KpiLabel>
        <KpiValue>{fmtCurrency(summary.amountSpent)}</KpiValue>
        <KpiSub>{fmtPct1(spentPct)}% of total</KpiSub>
      </div>
      <div className={KPI_CARD_EMPHASIS}>
        <KpiLabel>Overall Pacing</KpiLabel>
        <KpiValue>
          {summary.overallPacingPct !== null
            ? `${fmtPct1(summary.overallPacingPct)}%`
            : "—"}
        </KpiValue>
        <KpiSub>{overallPacingLabel(summary.overallPacingPct)}</KpiSub>
      </div>
      <div className={KPI_CARD_EMPHASIS}>
        <KpiLabel>Behind Pace (&lt;{PACING_UNDER_MAX}%)</KpiLabel>
        <KpiValue className="text-status-under">{summary.behindCount}</KpiValue>
        <KpiSub>Campaigns</KpiSub>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Ahead Pace (&gt;{PACING_ON_MAX}%)</KpiLabel>
        <KpiValue>{summary.overCount}</KpiValue>
        <KpiSub>Campaigns</KpiSub>
      </div>
    </div>
  );
}

function KpiLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs font-semibold tracking-wide text-muted-foreground">
      {children}
    </span>
  );
}

function KpiValue({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "text-lg font-bold tabular-nums leading-none text-foreground lg:text-xl",
        className
      )}
    >
      {children}
    </span>
  );
}

function KpiSub({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-xs font-medium text-muted-foreground">
      {children}
    </span>
  );
}
