import type { ReportRegionBlock, TraffickingStatusBlock } from "@/lib/timeline";

/** One numbered Tactic Summary line — always ends with `: status` or bare `:`. */
export function formatSummaryRegionLine(
  block: ReportRegionBlock,
  index: number
): string {
  const suffix = block.dateLabel ? `: ${block.dateLabel}` : ":";
  return `${index + 1}. ${block.heading}${suffix}`;
}

/** Trafficking Status on a single line; collapses manual line breaks to spaces. */
export function formatTraffickingStatusLine(block: TraffickingStatusBlock): string {
  const text = block.text.replace(/\s*\n+\s*/g, " ").trim();
  return `${block.label}: ${text}`;
}
