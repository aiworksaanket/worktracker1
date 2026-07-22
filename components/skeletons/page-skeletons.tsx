import { Skeleton } from "@/components/ui/skeleton";
import {
  CardSkeleton,
  FilterBarSkeleton,
  PageHeaderSkeleton,
  PillRowSkeleton,
  StatCardSkeleton,
  TableRowSkeleton,
} from "@/components/skeletons/primitives";

/** Dashboard body only — kept for route-level loading.tsx, not sub-page switches. */
export function DashboardContentSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-[1440px] flex-1 min-h-0 flex-col gap-3 px-8 py-4 lg:gap-4 animate-page-enter"
      aria-busy="true"
      aria-label="Loading dashboard view"
    >
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <CardSkeleton className="flex min-h-[200px] flex-col gap-4">
          <Skeleton className="h-4 w-40" />
          <div className="flex flex-1 items-center justify-center">
            <Skeleton className="size-32 rounded-full" />
          </div>
          <div className="flex justify-center gap-4">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-14" />
            <Skeleton className="h-3 w-16" />
          </div>
        </CardSkeleton>
        <CardSkeleton className="flex min-h-[200px] flex-col gap-3">
          <Skeleton className="h-4 w-48" />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
        </CardSkeleton>
        <CardSkeleton className="flex min-h-[200px] flex-col gap-3">
          <Skeleton className="h-4 w-44" />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
        </CardSkeleton>
      </div>
      <CardSkeleton className="flex flex-col gap-3 p-0 overflow-hidden">
        <div className="border-b border-border px-5 py-3">
          <Skeleton className="h-4 w-56" />
        </div>
        <TableRowSkeleton cols={5} />
        <TableRowSkeleton cols={5} />
        <TableRowSkeleton cols={5} />
        <TableRowSkeleton cols={5} />
      </CardSkeleton>
      <div className="grid gap-3 md:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
    </div>
  );
}

/** Dashboard — full route loading (header + body). */
export function DashboardLoadingSkeleton() {
  return (
    <div
      className="flex min-h-0 flex-col bg-background"
      aria-busy="true"
      aria-label="Loading Dashboard"
    >
      <PageHeaderSkeleton titleWidth="w-28" />
      <DashboardContentSkeleton />
    </div>
  );
}

/** Campaign Builder list — type groups + campaign rows. */
export function BuilderListLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Campaign Builder"
    >
      <PageHeaderSkeleton titleWidth="w-44" showAction />
      <div className="mx-auto flex max-w-[1100px] flex-col gap-6 px-8 py-8">
        {[0, 1].map((g) => (
          <CardSkeleton key={g} className="flex flex-col gap-4 p-0 overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-8 w-24 rounded-md" />
            </div>
            <div className="flex flex-col gap-2 px-5 pb-5">
              <TableRowSkeleton cols={4} />
              <TableRowSkeleton cols={4} />
              <TableRowSkeleton cols={4} />
            </div>
          </CardSkeleton>
        ))}
      </div>
    </div>
  );
}

/** Campaign Builder workspace — region/tactic editor shell. */
export function BuilderWorkspaceLoadingSkeleton() {
  return (
    <div
      className="flex h-full min-h-screen flex-col bg-background"
      aria-busy="true"
      aria-label="Loading Campaign Builder workspace"
    >
      <PageHeaderSkeleton titleWidth="w-48" showAction />
      <div className="flex flex-1 gap-0 overflow-hidden">
        <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r border-border p-4 md:flex">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
          <Skeleton className="h-9 w-full rounded-md" />
        </aside>
        <div className="flex flex-1 flex-col gap-4 p-6">
          <Skeleton className="h-5 w-40" />
          <CardSkeleton className="flex flex-col gap-3">
            <PillRowSkeleton />
            <Skeleton className="h-24 w-full rounded-md" />
          </CardSkeleton>
          <CardSkeleton className="flex flex-col gap-3">
            <PillRowSkeleton widths={["w-24", "w-20", "w-28"]} />
            <Skeleton className="h-32 w-full rounded-md" />
          </CardSkeleton>
        </div>
      </div>
    </div>
  );
}

/** Timeline workspace body — filters + document preview with regions/rows. */
export function TimelineContentSkeleton() {
  return (
    <div
      className="flex flex-col gap-6 animate-page-enter"
      aria-busy="true"
      aria-label="Loading timeline view"
    >
      {/* Filters */}
      <CardSkeleton className="overflow-hidden p-0">
        <div className="border-b border-border px-6 py-5">
          <Skeleton className="mb-3 h-3 w-28" />
          <PillRowSkeleton widths={["w-20", "w-24", "w-16"]} />
        </div>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3 px-6 py-5">
          <div className="flex w-64 flex-col gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
          <div className="flex w-36 flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
          <div className="flex w-36 flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </CardSkeleton>

      {/* Preview document */}
      <CardSkeleton className="flex min-h-[320px] flex-col gap-5 p-6">
        {/* Timeline title */}
        <Skeleton className="h-5 w-[min(100%,28rem)]" />

        {/* Region blocks with bullet rows */}
        {[0, 1].map((block) => (
          <div key={block} className="flex flex-col gap-2 pl-1">
            <div className="flex items-center gap-2">
              <Skeleton className="size-1.5 rounded-full" />
              <Skeleton className="h-4 w-56" />
            </div>
            <div className="ml-5 flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-[85%]" />
              <Skeleton className="h-3.5 w-[70%]" />
              <Skeleton className="h-3.5 w-[78%]" />
            </div>
          </div>
        ))}

        <div className="mt-2 flex flex-col gap-2 pl-1">
          <div className="flex items-center gap-2">
            <Skeleton className="size-1.5 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <div className="ml-5 flex flex-col gap-1.5">
            <Skeleton className="h-3.5 w-[60%]" />
            <Skeleton className="h-3.5 w-[72%]" />
          </div>
        </div>
      </CardSkeleton>
    </div>
  );
}

/** Timeline — full route loading (page header + workspace). */
export function TimelineLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Campaign Timeline"
    >
      <PageHeaderSkeleton titleWidth="w-48" />
      <div className="mx-auto flex max-w-[1100px] flex-col gap-6 px-8 py-6">
        <TimelineContentSkeleton />
      </div>
    </div>
  );
}

/** Campaign Pacing overview — KPI row + tactic cards. */
export function PacingOverviewLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Campaign Pacing"
    >
      <PageHeaderSkeleton titleWidth="w-40" showAction />
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-8 py-6">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <CardSkeleton key={i} className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-4 w-12" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <div className="flex gap-4">
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-16" />
                <Skeleton className="h-3 w-16" />
              </div>
            </CardSkeleton>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Pacing tactic detail — table-heavy layout. */
export function PacingDetailLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Pacing detail"
    >
      <PageHeaderSkeleton titleWidth="w-52" showAction />
      <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-8 py-6">
        <FilterBarSkeleton groups={1} />
        <CardSkeleton className="overflow-hidden p-0">
          <TableRowSkeleton cols={6} />
          <TableRowSkeleton cols={6} />
          <TableRowSkeleton cols={6} />
          <TableRowSkeleton cols={6} />
          <TableRowSkeleton cols={6} />
          <TableRowSkeleton cols={6} />
        </CardSkeleton>
      </div>
    </div>
  );
}

/** Nameplates list page. */
export function NameplatesLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Nameplates"
    >
      <PageHeaderSkeleton titleWidth="w-36" showAction />
      <div className="mx-auto flex max-w-[900px] flex-col gap-4 px-8 py-8">
        <CardSkeleton className="overflow-hidden p-0">
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
          <TableRowSkeleton cols={3} />
        </CardSkeleton>
      </div>
    </div>
  );
}
