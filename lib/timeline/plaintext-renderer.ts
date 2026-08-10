/**
 * Timeline plain-text renderer.
 *
 * Consumes the shared TimelineReport data model only — no generation logic.
 * Used as the text/plain clipboard fallback for paste targets that ignore HTML.
 */

import type {
  ReportRegionBlock,
  ReportRow,
  TacticReport,
  TimelineReport,
  TraffickingStatusBlock,
} from "@/lib/timeline";
import {
  isEvergreenTitle,
  segmentTopSpacing,
  type SegmentTopSpacing,
  timelineRenderSegments,
} from "@/lib/timeline/render-sections";
import {
  formatSummaryRegionLine,
  formatTraffickingStatusLine,
} from "@/lib/timeline/tactic-summary-format";
import { isTacticSummaryTitle } from "@/lib/timeline/tactic-summary-template";

/** Indentation mirrors the browser preview hierarchy (pl-6 / pl-12). */
const INDENT_REGION = "    ";
const INDENT_BULLET = "        ";

function rowText(row: ReportRow): string {
  const langs = row.languages ? ` (${row.languages})` : "";
  const date = row.date ? ` - ${row.date}` : "";
  return `${row.nameplates}${langs}${date}`;
}

function regionText(block: ReportRegionBlock, index: number): string {
  const out: string[] = [];
  const date = block.dateLabel ? `: ${block.dateLabel}` : "";
  out.push(`${INDENT_REGION}${index + 1}. ${block.heading}${date}`);
  out.push("");
  for (const row of block.rows) {
    out.push(`${INDENT_BULLET}• ${rowText(row)}`);
  }
  return out.join("\n");
}

function summaryTacticText(tactic: TacticReport): string {
  const lines = tactic.regions.map((block, i) =>
    `${INDENT_REGION}${formatSummaryRegionLine(block, i)}`
  );
  return `${tactic.title}\n\n${lines.join("\n")}`;
}

function compactTacticText(tactic: TacticReport): string {
  const lines = tactic.regions.map((block, i) =>
    `${INDENT_REGION}${formatSummaryRegionLine(block, i)}`
  );
  return `${tactic.title}\n\n${lines.join("\n")}`;
}

function tacticText(tactic: TacticReport): string {
  if (isTacticSummaryTitle(tactic.title)) {
    return summaryTacticText(tactic);
  }
  if (isEvergreenTitle(tactic.title)) {
    return compactTacticText(tactic);
  }
  const body = tactic.regions
    .map((block, i) => regionText(block, i))
    .join("\n\n");
  return `${tactic.title}\n\n${body}`;
}

function traffickingStatusText(block: TraffickingStatusBlock): string {
  return formatTraffickingStatusLine(block);
}

function segmentGap(spacing: SegmentTopSpacing): string {
  return spacing === "compact" ? "\n" : "\n\n";
}
export function renderTimelinePlainText(report: TimelineReport): string {
  const segments = timelineRenderSegments(report);
  const parts: string[] = [];
  let previous: (typeof segments)[number] | null = null;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const gap = segmentTopSpacing(previous, segment);

    if (
      segment.kind === "tactic" &&
      isTacticSummaryTitle(segment.tactic.title)
    ) {
      const next = segments[i + 1];
      const trafficking = next?.kind === "trafficking" ? next.block : null;

      if (parts.length > 0) {
        parts.push(segmentGap(gap));
      }
      parts.push(tacticText(segment.tactic));
      if (trafficking) {
        parts.push("\n\n");
        parts.push(traffickingStatusText(trafficking));
        previous = next;
        i += 1;
      } else {
        previous = segment;
      }
      continue;
    }

    if (parts.length > 0) {
      parts.push(segmentGap(gap));
    }

    if (segment.kind === "trafficking") {
      parts.push(traffickingStatusText(segment.block));
    } else {
      parts.push(tacticText(segment.tactic));
    }
    previous = segment;
  }

  return parts.join("") + (parts.length > 0 ? "\n" : "");
}
