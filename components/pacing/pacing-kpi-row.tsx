"use client";

import { cn } from "@/lib/utils";
import {
  fmtCurrency,
  fmtPct1,
  overallPacingLabel,
} from "@/lib/pacing/calculate";
import type { PacingViewSummary } from "@/lib/pacing/types";

const KPI_CARD =
  "flex min-h-[5.5rem] flex-col justify-between rounded-lg border border-border bg-card p-4 shadow-sm";

type Props = {
  summary: PacingViewSummary;
  className?: string;
};

export function PacingKpiRow({ summary, className }: Props) {
  const spentPct =
    summary.totalBudget > 0
      ? (summary.amountSpent / summary.totalBudget) * 100
      : 0;

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-1.5 md:grid-cols-3 lg:grid-cols-6",
        className
      )}
    >
      <div className={KPI_CARD}>
        <KpiLabel>Total Budget</KpiLabel>
        <KpiValue>{fmtCurrency(summary.totalBudget)}</KpiValue>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Amount Spent</KpiLabel>
        <KpiValue>{fmtCurrency(summary.amountSpent)}</KpiValue>
        <KpiSub>{fmtPct1(spentPct)}% of total budget</KpiSub>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Overall Pacing</KpiLabel>
        <KpiValue>
          {summary.overallPacingPct !== null
            ? `${fmtPct1(summary.overallPacingPct)}%`
            : "—"}
        </KpiValue>
        <KpiSub>{overallPacingLabel(summary.overallPacingPct)}</KpiSub>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Campaigns</KpiLabel>
        <KpiValue>{summary.campaignCount}</KpiValue>
        <KpiSub>Across 4 tactics</KpiSub>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Behind Pace</KpiLabel>
        <KpiValue className="text-primary">{summary.behindCount}</KpiValue>
        <KpiSub>Campaigns</KpiSub>
      </div>
      <div className={KPI_CARD}>
        <KpiLabel>Ahead of Pace</KpiLabel>
        <KpiValue>{summary.overCount}</KpiValue>
        <KpiSub>Campaigns</KpiSub>
      </div>
    </div>
  );
}

function KpiLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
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
    <span className="text-[11px] font-medium text-muted-foreground">
      {children}
    </span>
  );
}
