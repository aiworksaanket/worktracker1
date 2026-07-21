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
} from "@/lib/timeline";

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

function tacticText(tactic: TacticReport): string {
  const body = tactic.regions
    .map((block, i) => regionText(block, i))
    .join("\n\n");
  return `${tactic.title}\n\n${body}`;
}

/** Serialize a timeline report to plain text for clipboard fallback. */
export function renderTimelinePlainText(report: TimelineReport): string {
  return report.tactics.map(tacticText).join("\n\n") + "\n";
}
