import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: ReactNode;
  breadcrumbs?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

/** Sticky page chrome shared across Dashboard, Tracker, Timeline, Pacing, Builder. */
export function PageHeader({
  title,
  description,
  breadcrumbs,
  actions,
  className,
}: Props) {
  const hasSub = Boolean(breadcrumbs || description);

  return (
    <header
      className={cn(
        "sticky top-0 z-10 border-b border-border bg-card/80 backdrop-blur-md",
        className
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-4 px-8",
          hasSub ? "min-h-16 py-3" : "h-16"
        )}
      >
        <div className="min-w-0 flex-1">
          {breadcrumbs ? (
            <div className="mb-0.5 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              {breadcrumbs}
            </div>
          ) : null}
          <h2 className="truncate text-lg font-bold leading-tight text-foreground">
            {title}
          </h2>
          {description ? (
            <div className="mt-0.5 text-xs font-medium text-muted-foreground">
              {description}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-3">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}
