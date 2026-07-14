"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { filterButtonVariants } from "@/components/ui/button";
import type { PacingDashboardCardData } from "@/lib/pacing/dashboard-summary";
import {
  OVERALL,
  filterItems,
  calculateOverallStats,
  calculateTacticStats,
  calculateRegionStats,
  pct,
  fmtPct1,
  type DashItem,
  type TrendCount,
  type CompletionRow,
} from "@/lib/dashboard-stats";
import {
  DonutChart,
  type DonutSegment,
} from "@/components/dashboard-charts";
import { PendingCreativeRequirements } from "@/components/pending-creative-requirements";
import type {
  PendingCreativeDetail,
  TypeRegionMeta,
} from "@/lib/pending-creative-requirements";

type Props = {
  types: string[];
  items: DashItem[];
  pendingDetails: PendingCreativeDetail[];
  regionMeta: TypeRegionMeta[];
  trendCounts: TrendCount[];
  tacticOrder: string[];
  regionOrder: string[];
  pacingSummaries: PacingDashboardCardData[];
};

// Donut / legend — red = completed (Live), grey = pending workload.
const COLOR_LIVE = "var(--primary)";
const COLOR_PENDING = "var(--muted-foreground)";
const COLOR_APPROVAL = "var(--border)";

// ─── Main export ──────────────────────────────────────────────────────────────

export function DashboardClient({
  types,
  items,
  pendingDetails,
  regionMeta,
  trendCounts: _trendCounts,
  tacticOrder,
  regionOrder,
  pacingSummaries,
}: Props) {
  const [scope, setScope] = useState<string>(OVERALL);

  const scoped = useMemo(() => filterItems(items, scope), [items, scope]);
  const overall = useMemo(() => calculateOverallStats(scoped), [scoped]);
  const tacticRows = useMemo(
    () => calculateTacticStats(scoped, tacticOrder),
    [scoped, tacticOrder]
  );
  const regionRows = useMemo(
    () => calculateRegionStats(scoped, regionOrder),
    [scoped, regionOrder]
  );

  const donutSegments: DonutSegment[] = [
    { label: "Live", value: overall.live, color: COLOR_LIVE },
    { label: "Pending", value: overall.pending, color: COLOR_PENDING },
    { label: "Approvals", value: overall.approval, color: COLOR_APPROVAL },
  ];

  const pills = [
    { key: OVERALL, label: "All Campaigns (Overall)" },
    ...types.map((t) => ({ key: t, label: t })),
  ];

  const isOverall = scope === OVERALL;

  const overallProgressPanel = (
    <OverallProgressPanel overall={overall} donutSegments={donutSegments} />
  );

  return (
    <div
      className={cn(
        "flex min-h-0 flex-col bg-background",
        isOverall && "h-full"
      )}
    >
      {/* ── Sticky page header (matches Tracker / Timeline / Campaign Builder) */}
      <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center border-b border-border bg-card/80 px-8 backdrop-blur-md">
        <h2 className="text-lg font-bold text-foreground">Dashboard</h2>
      </header>

      <div className="shrink-0 bg-background px-8 pb-1 pt-4">
        <div className="flex flex-wrap gap-2">
          {pills.map((p) => (
            <button
              key={p.key}
              onClick={() => setScope(p.key)}
              className={cn(filterButtonVariants({ active: scope === p.key }))}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={cn(
          "mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 flex-col p-3 lg:p-4",
          isOverall && "overflow-hidden"
        )}
      >
      {overall.total === 0 ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center text-sm text-muted-foreground">
          No tracker data for{" "}
          {scope === OVERALL ? "active campaigns" : <strong>{scope}</strong>} yet.
        </div>
      ) : (
        <div
          className={cn(
            isOverall
              ? "flex min-h-0 flex-1 flex-col overflow-hidden max-md:overflow-y-auto"
              : "flex flex-col gap-1.5"
          )}
        >
          {isOverall ? (
            <div className={DASHBOARD_GRID}>
              <div className={DASHBOARD_ROW}>
                {overallProgressPanel}

                <CompletionCard
                  title="Tactic Overview (Completion %)"
                  colHead="Tactic"
                  rows={tacticRows}
                  embedded
                />
                <CompletionCard
                  title="Region Overview (Completion %)"
                  colHead="Region"
                  rows={regionRows}
                  embedded
                />
              </div>

              <div className={DASHBOARD_ROW}>
                {pacingSummaries.map((summary) => (
                  <CampaignPacingCard key={summary.viewSlug} summary={summary} />
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className={DASHBOARD_GRID_CAMPAIGN}>
                <OverallProgressPanel
                  overall={overall}
                  donutSegments={donutSegments}
                  cellClass={DASHBOARD_CELL_SUMMARY}
                />

                <CompletionCard
                  title="Tactic Overview (Completion %)"
                  colHead="Tactic"
                  rows={tacticRows}
                  embedded
                  cellClass={DASHBOARD_CELL_SUMMARY}
                />
                <CompletionCard
                  title="Region Overview (Completion %)"
                  colHead="Region"
                  rows={regionRows}
                  embedded
                  cellClass={DASHBOARD_CELL_SUMMARY}
                />
              </div>

              <div className="mt-8">
                <PendingCreativeRequirements
                  scope={scope}
                  details={pendingDetails}
                  regionMeta={regionMeta}
                  regionOrder={regionOrder}
                />
              </div>
            </>
          )}
        </div>
      )}
      </div>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: ReactNode }) {
  return (
    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
      {children}
    </span>
  );
}

const DONUT_SIZE = 168;
const DONUT_STROKE = 22;

/** Shared dashboard cell — fills grid area and shrinks with viewport. */
const DASHBOARD_CELL =
  "flex h-full min-h-0 flex-col p-4 lg:p-5";

/** Campaign summary row — same cards, content height (no empty grid row). */
const DASHBOARD_CELL_SUMMARY =
  "flex min-h-[17rem] flex-col p-4 lg:min-h-[18rem] lg:p-5";

/** Individual card chrome (separate panels, tight grid spacing). */
const DASHBOARD_CARD =
  "overflow-hidden rounded-lg border border-border bg-card shadow-sm";

const DASHBOARD_GRID =
  "flex min-h-0 flex-col gap-1.5 md:h-full md:overflow-hidden md:gap-1.5";

const DASHBOARD_ROW =
  "grid shrink-0 grid-cols-1 gap-1 md:min-h-0 md:flex-1 md:grid-cols-3 md:gap-1.5 md:items-stretch";

/** Campaign Pacing row — shares bottom 50% of the dashboard grid. */
const DASHBOARD_CELL_PACING =
  "flex h-full min-h-0 flex-col p-3 lg:p-4";

/** Campaign scope: one row of summary cards above pending creatives. */
const DASHBOARD_GRID_CAMPAIGN =
  "grid shrink-0 grid-cols-1 gap-1 md:grid-cols-3 md:gap-1.5 md:items-stretch";

function OverallProgressPanel({
  overall,
  donutSegments,
  cellClass = DASHBOARD_CELL,
}: {
  overall: ReturnType<typeof calculateOverallStats>;
  donutSegments: DonutSegment[];
  cellClass?: string;
}) {
  return (
    <section className={cn(cellClass, DASHBOARD_CARD)}>
      <SectionLabel>Overall Progress</SectionLabel>
      <div className="flex min-h-0 flex-1 items-center justify-center py-1">
        <DonutChart
          segments={donutSegments}
          centerTop={`${fmtPct1(overall.pct)}%`}
          centerBottom="Complete"
          size={DONUT_SIZE}
          stroke={DONUT_STROKE}
        />
      </div>
      <div className="mt-auto shrink-0 grid grid-cols-4 divide-x divide-border overflow-hidden rounded-lg border border-border">
        <KpiBox
          label="Total Ads"
          value={overall.total}
          pct={overall.total > 0 ? 100 : 0}
        />
        <KpiBox
          label="Live"
          value={overall.live}
          pct={pct(overall.live, overall.total)}
        />
        <KpiBox
          label="Pending"
          value={overall.pending}
          pct={pct(overall.pending, overall.total)}
        />
        <KpiBox
          label="Approvals"
          value={overall.approval}
          pct={pct(overall.approval, overall.total)}
        />
      </div>
    </section>
  );
}

function KpiBox({
  label,
  value,
  pct,
}: {
  label: string;
  value: number;
  pct: number;
}) {
  return (
    <div className="flex flex-col items-center px-1 py-2 text-center">
      <span className="text-[10px] font-bold uppercase leading-none tracking-wide text-foreground">
        {label}
      </span>
      <span className="mt-1 text-lg font-bold leading-none tabular-nums text-foreground lg:text-xl">
        {value.toLocaleString()}
      </span>
      <span className="mt-0.5 text-[10px] tabular-nums text-muted-foreground">
        {fmtPct1(pct)}%
      </span>
    </div>
  );
}

function MiniBar({ value, variant = "completion" }: { value: number; variant?: "completion" | "share" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div
        className={cn(
          "h-full rounded-full transition-all duration-500",
          variant === "completion" ? "bg-primary" : "bg-muted-foreground/45"
        )}
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

function CompletionCard({
  title,
  colHead,
  rows,
  footer,
  footerHref,
  embedded,
  cellClass = DASHBOARD_CELL,
  className,
}: {
  title: string;
  colHead: string;
  rows: CompletionRow[];
  footer?: string;
  footerHref?: string;
  embedded?: boolean;
  cellClass?: string;
  className?: string;
}) {
  return (
    <section
      className={cn(cellClass, DASHBOARD_CARD, className)}
    >
      <SectionLabel>{title}</SectionLabel>
      <div className="mt-2 flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="grid grid-cols-[1fr_auto_1.1fr] items-center gap-2 pb-2 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">
          <span>{colHead}</span>
          <span className="whitespace-nowrap text-right">Live / Total</span>
          <span className="text-right">Done</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {rows.map((r) => (
            <div
              key={r.name}
              className="grid grid-cols-[1fr_auto_1.1fr] items-center gap-2 border-t border-border/60 py-1.5"
            >
              <span className="text-xs font-semibold text-foreground">{r.name}</span>
              <span className="whitespace-nowrap text-right text-[10px] tabular-nums text-muted-foreground">
                {r.live} / {r.total}
              </span>
              <div className="flex items-center gap-1.5">
                <MiniBar value={r.pct} />
                <span className="w-10 text-right text-[10px] font-semibold tabular-nums text-foreground">
                  {fmtPct1(r.pct)}%
                </span>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">No data.</p>
          )}
        </div>
      </div>
      {footer && footerHref && (
        <a
          href={footerHref}
          className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
        >
          {footer}
        </a>
      )}
    </section>
  );
}

function fmtCardCurrency(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function fmtLastUpdated(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not synced yet";
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Toronto",
  });
  return fmt.format(d);
}

/** Campaign Spend progress bar — Work Tracker red fill, light grey track only. */
function CampaignSpendBar({ pct }: { pct: number | null }) {
  const fill = pct !== null ? Math.min(Math.max(pct, 0), 100) : 0;
  return (
    <div className="mt-2">
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={pct ?? 0}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
          style={{ width: `${fill}%` }}
        />
      </div>
      <div className="mt-1 flex justify-end text-[10px] font-medium text-muted-foreground">
        <span>100%</span>
      </div>
    </div>
  );
}

function CampaignPacingCard({ summary }: { summary: PacingDashboardCardData }) {
  const total =
    summary.underCount + summary.onCount + summary.overCount;
  const pacingBucketPct = (count: number) => (total > 0 ? (count / total) * 100 : 0);

  return (
    <section className={cn(DASHBOARD_CELL_PACING, DASHBOARD_CARD)}>
      <SectionLabel>Campaign Pacing</SectionLabel>

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-foreground">{summary.viewLabel}</h3>
        <span className="text-lg font-bold tabular-nums leading-none text-foreground">
          {summary.campaignSpendPct !== null
            ? `${fmtPct1(summary.campaignSpendPct)}%`
            : "—"}
        </span>
      </div>
      <p className="text-[11px] font-medium text-muted-foreground">Campaign Spend</p>

      <CampaignSpendBar pct={summary.campaignSpendPct} />

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            Budget
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {fmtCardCurrency(summary.totalBudget)}
          </p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            Amount Spent
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {fmtCardCurrency(summary.amountSpent)}
          </p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            Campaigns
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {summary.campaignCount}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            Under Pace
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {summary.underCount}{" "}
            <span className="text-[10px] font-medium text-muted-foreground">
              ({fmtPct1(pacingBucketPct(summary.underCount))}%)
            </span>
          </p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            On Pace
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {summary.onCount}{" "}
            <span className="text-[10px] font-medium text-muted-foreground">
              ({fmtPct1(pacingBucketPct(summary.onCount))}%)
            </span>
          </p>
        </div>
        <div>
          <p className="text-[9px] font-bold uppercase tracking-widest text-muted-foreground">
            Over Pace
          </p>
          <p className="mt-0.5 text-sm font-bold tabular-nums text-foreground">
            {summary.overCount}{" "}
            <span className="text-[10px] font-medium text-muted-foreground">
              ({fmtPct1(pacingBucketPct(summary.overCount))}%)
            </span>
          </p>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
        <span>As of {fmtLastUpdated(summary.lastSyncAt)}</span>
        <Link
          href={`/pacing/${summary.viewSlug}`}
          className="font-semibold text-primary hover:underline"
        >
          View Pacing Details →
        </Link>
      </div>
    </section>
  );
}
