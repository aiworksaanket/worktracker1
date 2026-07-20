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

/**
 * Bar fill colors — CSS variables from the design system.
 * Prefer Tailwind `bg-status-*` classes in components when possible.
 */
export const PACING_BAR_COLORS: Record<PacingStatus, string> = {
  under: "var(--status-under)",
  on: "var(--status-on)",
  over: "var(--status-over)",
  not_live: "var(--status-not-live)",
};

/** Tailwind-friendly background classes for status badges. */
export const PACING_STATUS_BADGE_CLASS: Record<PacingStatus, string> = {
  under: "bg-status-under/20 text-foreground",
  on: "bg-status-on/20 text-foreground",
  over: "bg-status-over/20 text-foreground",
  not_live: "bg-muted text-muted-foreground",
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
