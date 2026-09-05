import {
  formatCampaignLabelWithYear,
  formatDate,
  newReportId,
  type TacticReport,
  type TraffickingStatusBlock,
} from "@/lib/timeline";
import {
  evergreenFirstDayKey,
  resolveEvergreenMonthYear,
} from "@/lib/timeline/evergreen-month";
import {
  TACTIC_SUMMARY_TITLE_PREFIX,
  TACTIC_SUMMARY_TITLE_SUFFIX,
  TRAFFICKING_STATUS_HEADING,
  TRAFFICKING_STATUS_TEXT_PREFIX,
  TRAFFICKING_STATUS_TEXT_SUFFIX,
  tacticSummaryLinesForCampaignType,
} from "@/lib/timeline/tactic-summary-template";

export type BuildTacticSummaryReportInput = {
  campaignName: string;
  campaignType: string;
  startDate: string | null;
  endDate: string | null;
};

function resolveCampaignLabel(input: BuildTacticSummaryReportInput): string {
  const monthYear = resolveEvergreenMonthYear({
    campaignName: input.campaignName,
    startDate: input.startDate,
    endDate: input.endDate,
  });
  return formatCampaignLabelWithYear(input.campaignName, monthYear.year);
}

/**
 * Build the default Tactic Summary tactic (tactic lines only — no Trafficking Status).
 * Returns null for campaign types without a defined template.
 */
export function buildTacticSummaryReport(
  input: BuildTacticSummaryReportInput
): TacticReport | null {
  const lines = tacticSummaryLinesForCampaignType(input.campaignType);
  if (!lines) return null;

  const monthYear = resolveEvergreenMonthYear({
    campaignName: input.campaignName,
    startDate: input.startDate,
    endDate: input.endDate,
  });
  const firstDayFormatted = formatDate(evergreenFirstDayKey(monthYear));
  const campaignLabel = resolveCampaignLabel(input);

  return {
    id: newReportId("tac"),
    title: `${TACTIC_SUMMARY_TITLE_PREFIX}${campaignLabel}${TACTIC_SUMMARY_TITLE_SUFFIX}`,
    regions: lines.map((line) => ({
      id: newReportId("reg"),
      heading: line.label,
      dateLabel: line.withEvergreenDate
        ? `All Regions - ${firstDayFormatted}`
        : "",
      rows: [],
    })),
  };
}

function festiveLineMatchesTactic(
  lineLabel: string,
  tacticName: string
): boolean {
  const line = lineLabel.toLowerCase();
  const tactic = tacticName.toLowerCase();
  if (tactic === "demand gen" || tactic === "demandgen") {
    return line === "demand gen";
  }
  if (tactic === "social") return line.includes("social");
  if (tactic === "display") return line.includes("offer display");
  if (tactic === "youtube") return line.includes("digital videos");
  return line.includes(tactic);
}

function festiveSummaryLineLabel(label: string): string {
  if (label === "Social Animated & Story/Reels") return "Social Animated";
  return label;
}

/**
 * Festive/cultural Tactic Summary. Title uses the user-entered stream name.
 * Skips Evergreen. When tacticNames is empty, keeps all remaining template lines.
 */
export function buildFestiveTacticSummaryReport(
  input: BuildTacticSummaryReportInput & {
    streamName: string;
    tacticNames?: string[];
  }
): TacticReport | null {
  const streamName = input.streamName.trim();
  if (!streamName) return null;

  const lines = tacticSummaryLinesForCampaignType(input.campaignType);
  if (!lines) return null;

  const withoutEvergreen = lines.filter((line) => !line.withEvergreenDate);
  const tacticNames = (input.tacticNames ?? []).map((n) => n.trim()).filter(Boolean);
  const selected =
    tacticNames.length === 0
      ? withoutEvergreen
      : withoutEvergreen.filter((line) =>
          tacticNames.some((name) => festiveLineMatchesTactic(line.label, name))
        );
  if (selected.length === 0) return null;

  const campaignLabel = resolveCampaignLabel(input);
  return {
    id: newReportId("tac"),
    title: `${TACTIC_SUMMARY_TITLE_PREFIX}${campaignLabel} - ${streamName}${TACTIC_SUMMARY_TITLE_SUFFIX}`,
    regions: selected.map((line) => ({
      id: newReportId("reg"),
      heading: festiveSummaryLineLabel(line.label),
      dateLabel: "",
      rows: [],
    })),
  };
}

/** Separate editable Trafficking Status block (not part of Tactic Summary regions). */
export function buildTraffickingStatusBlock(
  input: BuildTacticSummaryReportInput
): TraffickingStatusBlock {
  const campaignLabel = resolveCampaignLabel(input);
  return {
    id: newReportId("trf"),
    label: TRAFFICKING_STATUS_HEADING,
    text: `${TRAFFICKING_STATUS_TEXT_PREFIX}${campaignLabel}${TRAFFICKING_STATUS_TEXT_SUFFIX}`,
  };
}
