import type { PacingCampaignRow, PacingStatus } from "@/lib/pacing/types";

/**
 * Shared pacing status thresholds — single source of truth for the module.
 *
 * < 90%       → Under Pacing (red bar)
 * 90% – 100%  → On Pace (green bar)
 * > 100%      → Over Pacing (blue bar)
 */
export const PACING_UNDER_MAX = 90;
export const PACING_ON_MAX = 100;

export function classifyPacingStatus(pacingPct: number | null): PacingStatus {
  if (pacingPct === null || Number.isNaN(pacingPct)) return "on";
  if (pacingPct < PACING_UNDER_MAX) return "under";
  if (pacingPct > PACING_ON_MAX) return "over";
  return "on";
}

/** Rows included in KPI totals, rollups, and pacing math. */
export function isPacingEligible(
  row: Pick<PacingCampaignRow, "isActive" | "isLive">
): boolean {
  return row.isActive && row.isLive;
}

/** Bar fill colors — only used for pacing progress bars. */
export const PACING_BAR_COLORS: Record<PacingStatus, string> = {
  under: "#FCA5A5",
  on: "#86EFAC",
  over: "#93C5FD",
  not_live: "#D1D5DB",
};

export function pacingStatusLabel(status: PacingStatus): string {
  switch (status) {
    case "under":
      return "Under Pace";
    case "on":
      return "On Pace";
    case "over":
      return "Over Pace";
    case "not_live":
      return "Not Live";
  }
}
