import type { TimelineReport, TacticReport, TraffickingStatusBlock } from "@/lib/timeline";
import { EVERGREEN_TITLE_SUFFIX } from "@/lib/timeline/evergreen-template";
import { isTacticSummaryTitle } from "@/lib/timeline/tactic-summary-template";

export function isEvergreenTitle(title: string): boolean {
  return title.includes(EVERGREEN_TITLE_SUFFIX);
}

export type TimelineRenderSegment =
  | { kind: "tactic"; tactic: TacticReport; tacticIndex: number }
  | { kind: "trafficking"; block: TraffickingStatusBlock };

function isPrependedSegment(segment: TimelineRenderSegment): boolean {
  if (segment.kind === "trafficking") return true;
  return (
    isTacticSummaryTitle(segment.tactic.title) ||
    isEvergreenTitle(segment.tactic.title)
  );
}

/** Top spacing between consecutive Timeline preview / export sections. */
export type SegmentTopSpacing = "compact" | "spaced" | "normal";

export function segmentTopSpacing(
  previous: TimelineRenderSegment | null,
  current: TimelineRenderSegment
): SegmentTopSpacing {
  if (!previous) return "compact";
  if (previous.kind === "trafficking") return "spaced";
  if (isPrependedSegment(previous) && isPrependedSegment(current)) {
    return "compact";
  }
  return "normal";
}

/**
 * Ordered segments for UI and clipboard renderers.
 * Follows `report.tactics` order. Trafficking Status is not a tactic — it
 * is emitted once after the last consecutive Tactic Summary (Regular, then
 * Festive when present), otherwise at the end.
 */
export function timelineRenderSegments(report: TimelineReport): TimelineRenderSegment[] {
  const segments: TimelineRenderSegment[] = [];
  let traffickingEmitted = false;

  for (let index = 0; index < report.tactics.length; index++) {
    const tactic = report.tactics[index];
    segments.push({ kind: "tactic", tactic, tacticIndex: index });
    const next = report.tactics[index + 1];
    if (
      report.traffickingStatus &&
      !traffickingEmitted &&
      isTacticSummaryTitle(tactic.title) &&
      !(next && isTacticSummaryTitle(next.title))
    ) {
      segments.push({ kind: "trafficking", block: report.traffickingStatus });
      traffickingEmitted = true;
    }
  }

  if (report.traffickingStatus && !traffickingEmitted) {
    segments.push({ kind: "trafficking", block: report.traffickingStatus });
  }

  return segments;
}
