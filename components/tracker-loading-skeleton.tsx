import { Skeleton } from "@/components/ui/skeleton";

/**
 * Tracker route loading placeholder — mirrors the Tracker workspace layout
 * (header, region/tactic filters, Pending/Live columns with nameplate rows).
 */
export function TrackerLoadingSkeleton() {
  return (
    <div
      className="min-h-screen bg-background"
      aria-busy="true"
      aria-label="Loading Tracker"
    >
      <header className="sticky top-0 z-10 flex h-16 items-center justify-between border-b border-border bg-card/80 px-8 backdrop-blur-md">
        <Skeleton className="h-6 w-24" />
        <Skeleton className="h-8 w-24 rounded-md" />
      </header>

      <div className="mx-auto flex max-w-[1600px] flex-col gap-8 px-8 py-8">
        {/* Region + Tactic filter row */}
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex flex-wrap items-start gap-12">
            <FilterGroupSkeleton pillWidths={["w-14", "w-16", "w-12", "w-20"]} />
            <FilterGroupSkeleton pillWidths={["w-20", "w-24", "w-16"]} />
          </div>
          <Skeleton className="h-8 w-[4.5rem] shrink-0 rounded-md" />
        </div>

        {/* Pending / Live columns */}
        <div className="grid grid-cols-2 gap-8">
          <TrackerColumnSkeleton labelWidth="w-16" cardCount={2} chipsPerCard={4} />
          <TrackerColumnSkeleton labelWidth="w-10" cardCount={2} chipsPerCard={3} />
        </div>
      </div>
    </div>
  );
}

function FilterGroupSkeleton({ pillWidths }: { pillWidths: string[] }) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-3 w-16" />
      <div className="flex flex-wrap gap-2">
        {pillWidths.map((width, i) => (
          <Skeleton key={i} className={`h-8 ${width} rounded-md`} />
        ))}
      </div>
    </div>
  );
}

function TrackerColumnSkeleton({
  labelWidth,
  cardCount,
  chipsPerCard,
}: {
  labelWidth: string;
  cardCount: number;
  chipsPerCard: number;
}) {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className={`h-4 ${labelWidth}`} />
      {Array.from({ length: cardCount }).map((_, i) => (
        <div
          key={i}
          className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
        >
          <Skeleton className="h-4 w-4/5" />
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: chipsPerCard }).map((_, j) => (
              <Skeleton key={j} className="h-7 w-11 rounded-full" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
