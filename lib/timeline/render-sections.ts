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
 * Ordered segments for UI and clipboard renderers:
 * Tactic Summary → Trafficking Status → Evergreen → normal tactics.
 */
export function timelineRenderSegments(report: TimelineReport): TimelineRenderSegment[] {
  const segments: TimelineRenderSegment[] = [];
  let index = 0;

  while (
    index < report.tactics.length &&
    isTacticSummaryTitle(report.tactics[index].title)
  ) {
    segments.push({
      kind: "tactic",
      tactic: report.tactics[index],
      tacticIndex: index,
    });
    index += 1;
  }

  if (report.traffickingStatus) {
    segments.push({ kind: "trafficking", block: report.traffickingStatus });
  }

  while (index < report.tactics.length) {
    segments.push({
      kind: "tactic",
      tactic: report.tactics[index],
      tacticIndex: index,
    });
    index += 1;
  }

  return segments;
}
