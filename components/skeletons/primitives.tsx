import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

/** Sticky page header placeholder matching `PageHeader`. */
export function PageHeaderSkeleton({
  titleWidth = "w-36",
  showAction = false,
  className,
}: {
  titleWidth?: string;
  showAction?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "sticky top-0 z-10 flex h-16 items-center justify-between border-b border-border bg-card/80 px-8 backdrop-blur-md",
        className
      )}
    >
      <Skeleton className={cn("h-6", titleWidth)} />
      {showAction ? <Skeleton className="h-8 w-28 rounded-md" /> : null}
    </header>
  );
}

export function PillRowSkeleton({
  widths = ["w-16", "w-20", "w-14", "w-24"],
  className,
}: {
  widths?: string[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {widths.map((w, i) => (
        <Skeleton key={i} className={cn("h-8 rounded-md", w)} />
      ))}
    </div>
  );
}

export function CardSkeleton({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-5 shadow-sm",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <CardSkeleton className="flex flex-col gap-3 p-4">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-8 w-16" />
      <Skeleton className="h-3 w-28" />
    </CardSkeleton>
  );
}

export function TableRowSkeleton({ cols = 4 }: { cols?: number }) {
  return (
    <div className="flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0">
      {Array.from({ length: cols }).map((_, i) => (
        <Skeleton
          key={i}
          className={cn("h-4", i === 0 ? "w-32 flex-1" : "w-16")}
        />
      ))}
    </div>
  );
}

export function FilterBarSkeleton({
  groups = 2,
  className,
}: {
  groups?: number;
  className?: string;
}) {
  return (
    <CardSkeleton className={cn("p-4", className)}>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        {Array.from({ length: groups }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-3 w-16" />
            <PillRowSkeleton
              widths={i === 0 ? ["w-20", "w-24", "w-16"] : ["w-28", "w-28", "w-32"]}
            />
          </div>
        ))}
      </div>
    </CardSkeleton>
  );
}
