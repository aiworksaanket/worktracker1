import { newReportId, type TacticReport, type TimelineReport } from "@/lib/timeline";
import {
  TACTIC_SUMMARY_TITLE_PREFIX,
  TACTIC_SUMMARY_TITLE_SUFFIX,
  isTacticSummaryTitle,
} from "@/lib/timeline/tactic-summary-template";

export type TimelineTacticSummaryKind = "regular" | "festive";

export type TacticSummaryPersistedLine = {
  heading: string;
  dateLabel: string;
};

export type CampaignTacticSummarySnapshot = {
  regular: TacticSummaryPersistedLine[] | null;
  festive: TacticSummaryPersistedLine[] | null;
};

/** Regular summary title has no extra ` - {name}` before the shared suffix. */
export function isRegularTacticSummaryTitle(title: string): boolean {
  if (!isTacticSummaryTitle(title)) return false;
  if (!title.endsWith(TACTIC_SUMMARY_TITLE_SUFFIX)) return false;
  const before = title.slice(0, -TACTIC_SUMMARY_TITLE_SUFFIX.length);
  if (!before.startsWith(TACTIC_SUMMARY_TITLE_PREFIX)) return false;
  const rest = before.slice(TACTIC_SUMMARY_TITLE_PREFIX.length);
  return !rest.includes(" - ");
}

export function isFestiveTacticSummaryTitle(
  title: string,
  streamName?: string | null
): boolean {
  if (!isTacticSummaryTitle(title)) return false;
  const name = streamName?.trim();
  if (name) {
    return title.includes(` - ${name}${TACTIC_SUMMARY_TITLE_SUFFIX}`);
  }
  return !isRegularTacticSummaryTitle(title);
}

export function extractTacticSummarySections(
  report: TimelineReport
): CampaignTacticSummarySnapshot {
  let regular: TacticSummaryPersistedLine[] | null = null;
  let festive: TacticSummaryPersistedLine[] | null = null;
  for (const tactic of report.tactics) {
    if (!isTacticSummaryTitle(tactic.title)) continue;
    const lines = tactic.regions
      .map((region) => ({
        heading: region.heading.trim(),
        dateLabel: region.dateLabel.trim(),
      }))
      .filter((line) => line.heading.length > 0);
    if (isRegularTacticSummaryTitle(tactic.title)) {
      regular = lines;
    } else {
      festive = lines;
    }
  }
  return { regular, festive };
}

export function applyPersistedSummaryLines(
  tactic: TacticReport,
  lines: TacticSummaryPersistedLine[]
): TacticReport {
  return {
    ...tactic,
    regions: lines.map((line) => ({
      id: newReportId("reg"),
      heading: line.heading,
      dateLabel: line.dateLabel,
      rows: [],
    })),
  };
}

export function parsePersistedSummaryLines(
  raw: unknown
): TacticSummaryPersistedLine[] | null {
  if (!Array.isArray(raw)) return null;
  const lines: TacticSummaryPersistedLine[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const headingValue =
      typeof row.heading === "string" ? row.heading.trim() : "";
    const dateLabel =
      typeof row.dateLabel === "string"
        ? row.dateLabel.trim()
        : typeof row.date_label === "string"
          ? row.date_label.trim()
          : "";
    if (!headingValue) continue;
    lines.push({ heading: headingValue, dateLabel });
  }
  return lines;
}

export function toStoredSummaryLines(
  lines: TacticSummaryPersistedLine[]
): { heading: string; date_label: string }[] {
  return lines.map((line) => ({
    heading: line.heading,
    date_label: line.dateLabel,
  }));
}
