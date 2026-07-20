"use client";

import { cn } from "@/lib/utils";
import { fmtPct1 } from "@/lib/pacing/calculate";
import { PACING_STATUS_BADGE_CLASS } from "@/lib/pacing/status";
import type { PacingStatus } from "@/lib/pacing/types";

type Props = {
  pacingPct: number | null;
  pacingStatus: PacingStatus;
  className?: string;
};

export function PacingStatusBadge({ pacingPct, pacingStatus, className }: Props) {
  return (
    <span
      className={cn(
        "inline-flex min-w-[2.75rem] items-center justify-center rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        PACING_STATUS_BADGE_CLASS[pacingStatus],
        className
      )}
    >
      {pacingPct !== null ? `${fmtPct1(pacingPct)}%` : "—"}
    </span>
  );
}
