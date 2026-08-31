"use client";

import Link from "next/link";
import { useMemo, type ReactNode } from "react";

import { cn } from "@/lib/utils";
import { useLocationSearchParam } from "@/lib/client-location";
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
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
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
  // Scope is URL-driven (incl. shallow ?type= switches) against already-loaded items.
  const urlType = useLocationSearchParam("type");
  const scope =
    urlType && types.includes(urlType) ? urlType : OVERALL;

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
      <PageHeader title="Dashboard" />

      <div
        className={cn(
          "mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 flex-col gap-3 px-8 py-4 lg:gap-4",
          isOverall && "overflow-hidden"
        )}
      >
      {overall.total === 0 ? (
        <EmptyState
          title={
            scope === OVERALL
              ? "No tracker data yet"
              : `No tracker data for ${scope}`
          }
          description="Generate campaign structure and move creatives to Live in Tracker to populate this dashboard."
        />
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

              {pacingSummaries.length > 0 ? (
                <div className="flex min-h-0 flex-1 flex-col gap-2.5 md:gap-3">
                  <SectionLabel>Campaign Pacing</SectionLabel>
                  <div className={DASHBOARD_ROW}>
                    {pacingSummaries.map((summary) => (
                      <CampaignPacingCard
                        key={summary.viewSlug}
                        summary={summary}
                      />
                    ))}
                  </div>
                </div>
              ) : null}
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
    <h2 className="text-sm font-bold tracking-tight text-foreground">
      {children}
    </h2>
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
  "overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow duration-200 hover:shadow-md";

/** Upper summary row + Campaign Pacing band — larger gap separates the two. */
const DASHBOARD_GRID =
  "flex min-h-0 flex-col gap-6 md:h-full md:overflow-hidden md:gap-8";

const DASHBOARD_ROW =
  "grid shrink-0 grid-cols-1 gap-3 md:min-h-0 md:flex-1 md:grid-cols-3 md:gap-4 md:items-stretch";

/** Campaign Pacing row — shares bottom 50% of the dashboard grid. */
const DASHBOARD_CELL_PACING =
  "flex h-full min-h-0 flex-col p-3 lg:p-4";

/** Campaign scope: one row of summary cards above pending creatives. */
const DASHBOARD_GRID_CAMPAIGN =
  "grid shrink-0 grid-cols-1 gap-3 md:grid-cols-3 md:gap-4 md:items-stretch";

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
      <div className="mt-auto shrink-0 grid grid-cols-4 divide-x divide-border overflow-hidden rounded-lg border border-border bg-muted/20">
        <KpiBox
          label="Total Ads"
          value={overall.total}
          pct={overall.total > 0 ? 100 : 0}
          muted
        />
        <KpiBox
          label="Live"
          value={overall.live}
          pct={pct(overall.live, overall.total)}
          emphasize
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
  emphasize = false,
  muted = false,
}: {
  label: string;
  value: number;
  pct: number;
  emphasize?: boolean;
  muted?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-1 py-2 text-center",
        emphasize && "bg-primary/[0.06]"
      )}
    >
      <span className="text-[10px] font-semibold uppercase leading-none tracking-wider text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          "mt-1 font-bold leading-none tabular-nums text-foreground",
          emphasize ? "text-xl lg:text-2xl" : "text-lg lg:text-xl",
          muted && "text-muted-foreground"
        )}
      >
        {value.toLocaleString()}
      </span>
      <span className="mt-0.5 text-xs tabular-nums text-muted-foreground">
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
        <div className="grid grid-cols-[1fr_auto_1.1fr] items-center gap-2 px-1.5 pb-2 text-xs font-semibold tracking-wide text-muted-foreground">
          <span>{colHead}</span>
          <span className="whitespace-nowrap text-right">Live / Total</span>
          <span className="text-right">Done</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {rows.map((r) => (
            <div
              key={r.name}
              className="grid min-h-9 flex-1 grid-cols-[1fr_auto_1.1fr] items-center gap-2 rounded-md border-t border-border/60 px-1.5 py-2 transition-colors hover:bg-muted/40"
            >
              <span className="text-xs font-semibold text-foreground">{r.name}</span>
              <span className="whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">
                {r.live} / {r.total}
              </span>
              <div className="flex items-center gap-1.5">
                <MiniBar value={r.pct} />
                <span className="w-10 text-right text-xs font-semibold tabular-nums text-foreground">
                  {fmtPct1(r.pct)}%
                </span>
              </div>
            </div>
          ))}
          {rows.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No completion rows for this scope.
            </p>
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
      <div className="mt-1 flex justify-end text-xs font-medium text-muted-foreground">
        <span>100%</span>
      </div>
    </div>
  );
}

function PacingStatCell({
  label,
  children,
  labelClassName,
}: {
  label: string;
  children: ReactNode;
  labelClassName?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col items-center justify-center px-2 py-1 text-center">
      <p
        className={cn(
          "text-xs font-semibold tracking-wide text-muted-foreground",
          labelClassName
        )}
      >
        {label}
      </p>
      <div className="mt-1 text-sm font-bold tabular-nums text-foreground">
        {children}
      </div>
    </div>
  );
}

function CampaignPacingCard({ summary }: { summary: PacingDashboardCardData }) {
  // Settings OFF: keep the same card slot so Dashboard layout does not reflow.
  if (!summary.showPacing) {
    return (
      <section className={cn(DASHBOARD_CELL_PACING, DASHBOARD_CARD)}>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 text-center">
          <p className="text-sm font-medium text-muted-foreground">
            No pacing view selected
          </p>
          <p className="mt-1 max-w-[16rem] text-xs text-muted-foreground/80">
            Turn on Show Pacing in Settings → Dashboard.
          </p>
        </div>
      </section>
    );
  }

  const total =
    summary.underCount + summary.onCount + summary.overCount;
  const pacingBucketPct = (count: number) => (total > 0 ? (count / total) * 100 : 0);

  return (
    <section className={cn(DASHBOARD_CELL_PACING, DASHBOARD_CARD)}>
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Campaign identity + spend */}
        <div className="shrink-0">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight text-foreground">
              {summary.viewLabel}
            </h3>
            <span className="text-xl font-bold tabular-nums leading-none text-foreground lg:text-2xl">
              {summary.campaignSpendPct !== null
                ? `${fmtPct1(summary.campaignSpendPct)}%`
                : "—"}
            </span>
          </div>
          <p className="text-xs font-medium text-muted-foreground">
            Campaign Spend
          </p>
          <CampaignSpendBar pct={summary.campaignSpendPct} />
        </div>

        {/* Budget / spend / campaign counts */}
        <div className="mt-3 flex min-h-0 flex-1 flex-col justify-center border-y border-border">
          <div className="grid grid-cols-3 divide-x divide-border">
            <PacingStatCell label="Budget">
              {fmtCardCurrency(summary.totalBudget)}
            </PacingStatCell>
            <PacingStatCell label="Amount Spent">
              {fmtCardCurrency(summary.amountSpent)}
            </PacingStatCell>
            <PacingStatCell label="Campaigns">
              {summary.campaignCount}
            </PacingStatCell>
          </div>
        </div>

        {/* Pace buckets */}
        <div className="flex min-h-0 flex-1 flex-col justify-center border-b border-border">
          <div className="grid grid-cols-3 divide-x divide-border">
            <PacingStatCell
              label="Under Pace"
              labelClassName="text-status-under"
            >
              {summary.underCount}{" "}
              <span className="text-xs font-medium text-muted-foreground">
                ({fmtPct1(pacingBucketPct(summary.underCount))}%)
              </span>
            </PacingStatCell>
            <PacingStatCell label="On Pace" labelClassName="text-status-on">
              {summary.onCount}{" "}
              <span className="text-xs font-medium text-muted-foreground">
                ({fmtPct1(pacingBucketPct(summary.onCount))}%)
              </span>
            </PacingStatCell>
            <PacingStatCell
              label="Over Pace"
              labelClassName="text-status-over"
            >
              {summary.overCount}{" "}
              <span className="text-xs font-medium text-muted-foreground">
                ({fmtPct1(pacingBucketPct(summary.overCount))}%)
              </span>
            </PacingStatCell>
          </div>
        </div>

        <div className="mt-auto flex shrink-0 items-center justify-between pt-2 text-xs text-muted-foreground">
          <span>As of {fmtLastUpdated(summary.lastSyncAt)}</span>
          <Link
            href={`/pacing/${summary.viewSlug}`}
            className="font-semibold text-primary hover:underline"
          >
            View Pacing Details →
          </Link>
        </div>
      </div>
    </section>
  );
}
