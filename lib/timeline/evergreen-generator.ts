import {
  formatCampaignLabelWithYear,
  formatDate,
  newReportId,
  type TacticReport,
} from "@/lib/timeline";
import {
  EVERGREEN_STATUS_PREFIX,
  EVERGREEN_TITLE_PREFIX,
  EVERGREEN_TITLE_SUFFIX,
  evergreenRegionLabelsForCampaignType,
} from "@/lib/timeline/evergreen-template";
import {
  evergreenFirstDayKey,
  resolveEvergreenMonthYear,
} from "@/lib/timeline/evergreen-month";

export type BuildEvergreenReportInput = {
  campaignName: string;
  /** From `campaigns.campaign_type` — used when regionLabels omitted. */
  campaignType: string;
  startDate: string | null;
  endDate: string | null;
  /** Resolved from campaign type template; overrides campaignType fallback. */
  regionLabels?: readonly string[];
};

/**
 * Build the default Evergreen tactic for a generated Timeline (first in tactics[]).
 * Uses campaign dates for month/year; name parsing is fallback only.
 */
export function buildEvergreenReport(
  input: BuildEvergreenReportInput
): TacticReport {
  const monthYear = resolveEvergreenMonthYear({
    campaignName: input.campaignName,
    startDate: input.startDate,
    endDate: input.endDate,
  });
  const firstDayKey = evergreenFirstDayKey(monthYear);
  const liveFrom = formatDate(firstDayKey);
  const campaignLabel = formatCampaignLabelWithYear(
    input.campaignName,
    monthYear.year
  );
  const regionLabels =
    input.regionLabels ??
    evergreenRegionLabelsForCampaignType(input.campaignType);

  return {
    id: newReportId("tac"),
    title: `${EVERGREEN_TITLE_PREFIX}${campaignLabel}${EVERGREEN_TITLE_SUFFIX}`,
    regions: regionLabels.map((regionLabel) => ({
      id: newReportId("reg"),
      heading: regionLabel,
      dateLabel: `${EVERGREEN_STATUS_PREFIX}${liveFrom}`,
      rows: [],
    })),
  };
}
