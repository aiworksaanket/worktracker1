import {
  isGiagCampaignType,
  isItttCampaignType,
  isNewcomerCampaignType,
} from "@/lib/timeline/evergreen-template";

export const TACTIC_SUMMARY_TITLE_PREFIX = "[TDA] Toyota - ";
export const TACTIC_SUMMARY_TITLE_SUFFIX = " - MC Assets In-market Status:";

export const TRAFFICKING_STATUS_HEADING = "Trafficking Status";
export const TRAFFICKING_STATUS_TEXT_PREFIX = "[TDA] Toyota - ";
export const TRAFFICKING_STATUS_TEXT_SUFFIX = " - Regional Trafficking Status";

export type TacticSummaryLineDef = {
  label: string;
  /** First line only — "All Regions - {Mon} 1 ({Weekday})". */
  withEvergreenDate?: boolean;
};

export const TACTIC_SUMMARY_LINES_NEWCOMER: readonly TacticSummaryLineDef[] = [
  { label: "Evergreen Display Banners", withEvergreenDate: true },
  { label: "Social Animated & Story/Reels" },
  { label: "Offer Display Banners" },
  { label: "Digital Videos" },
];

export const TACTIC_SUMMARY_LINES_ITTT: readonly TacticSummaryLineDef[] = [
  { label: "Evergreen Display Banners", withEvergreenDate: true },
  { label: "Demand Gen" },
  { label: "Social Animated & Story/Reels" },
  { label: "Offer Display Banners" },
  { label: "Digital Videos" },
  { label: "Offer Cricket Videos" },
  { label: "Offer DOOHs & Fantuan Banners" },
];

/** Known Tactic Summary headings, including Festive Social Animated. */
export const KNOWN_TACTIC_SUMMARY_HEADINGS: readonly string[] = [
  ...new Set([
    ...TACTIC_SUMMARY_LINES_NEWCOMER.map((line) => line.label),
    ...TACTIC_SUMMARY_LINES_ITTT.map((line) => line.label),
    "Social Animated",
  ]),
];

export const TACTIC_SUMMARY_ALL_REGIONS = "All Regions";

/** Tactic Summary template for a campaign type, or null when unsupported. */
export function tacticSummaryLinesForCampaignType(
  campaignType: string
): readonly TacticSummaryLineDef[] | null {
  if (isNewcomerCampaignType(campaignType)) {
    return TACTIC_SUMMARY_LINES_NEWCOMER;
  }
  if (isItttCampaignType(campaignType) || isGiagCampaignType(campaignType)) {
    return TACTIC_SUMMARY_LINES_ITTT;
  }
  return null;
}

/** True for generated Tactic Summary tactics (skip normal timeline validation). */
export function isTacticSummaryTitle(title: string): boolean {
  return (
    title.includes(TACTIC_SUMMARY_TITLE_SUFFIX) &&
    !title.includes("Evergreen Display Banners")
  );
}
