"use client";

import { cn } from "@/lib/utils";
import { classifyPacingStatus, PACING_BAR_COLORS } from "@/lib/pacing/status";
import { fmtPct1 } from "@/lib/pacing/calculate";

type Props = {
  pacingPct: number | null;
  className?: string;
};

export function PacingBar({ pacingPct, className }: Props) {
  const status = classifyPacingStatus(pacingPct);
  const fill = pacingPct !== null ? Math.min(Math.max(pacingPct, 0), 100) : 0;
  const color = PACING_BAR_COLORS[status];

  return (
    <div
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full bg-muted",
        className
      )}
      role="progressbar"
      aria-valuenow={pacingPct ?? 0}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className="h-full rounded-full transition-[width] duration-500 ease-out"
        style={{ width: `${fill}%`, backgroundColor: color }}
      />
    </div>
  );
}

export function PacingPctText({
  pacingPct,
  className,
}: {
  pacingPct: number | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "shrink-0 text-sm font-semibold tabular-nums text-foreground",
        className
      )}
    >
      {pacingPct !== null ? `${fmtPct1(pacingPct)}%` : "—"}
    </span>
  );
}
