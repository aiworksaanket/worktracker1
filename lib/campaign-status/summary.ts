import { formatCampaignStatusDate } from "@/lib/campaign-status/format";
import type {
  CampaignStatusSheet,
  CampaignStatusTab,
} from "@/lib/campaign-status/types";
import {
  isGiagCampaignType,
  isItttCampaignType,
  isNewcomerCampaignType,
} from "@/lib/timeline/evergreen-template";
import {
  evergreenFirstDayKey,
  resolveEvergreenMonthYear,
} from "@/lib/timeline/evergreen-month";

/**
 * Summary projection: for each tactic, the FIRST date any item in that tactic
 * went live. Pure derivation over the existing Campaign Status projection —
 * no new Tracker query, no new taxonomy, no stored dates.
 *
 * Summary Date(tactic) = MIN(go_live_date) over all Live tracker items in the
 * tactic (across every region, sub-region, nameplate, and language). If nothing
 * is live yet, the tactic is Pending.
 *
 * Additionally, ITTT / GIAG / Newcomer campaigns get a MANUAL "Display Banners
 * (Evergreen)" row. It is NOT computed from Tracker: it defaults to the 1st of
 * the campaign month and is then maintained by the client in the sheet (the
 * sync preserves manual edits rather than overwriting them).
 */

/** Label for the manual Evergreen summary row (matches the Evergreen naming). */
export const EVERGREEN_SUMMARY_LABEL = "Display Banners (Evergreen)";

/** Summary-only Display label. The Google Sheet tab stays "Offer Display Banners". */
export const OFFER_DISPLAY_SUMMARY_LABEL = "Display Banners (Offer)";

/**
 * Client-facing tactic name for the Summary table.
 * Does not rename the Campaign Status / Google Sheet worksheet tab.
 */
export function summaryTacticLabel(tabLabel: string): string {
  if (tabLabel === "Offer Display Banners") return OFFER_DISPLAY_SUMMARY_LABEL;
  return tabLabel;
}

export type CampaignStatusSummaryRow = {
  /** 1-based row number ("S. No."). */
  index: number;
  /** Client-facing tactic name (reuses the Campaign Status tab label). */
  tactic: string;
  /** Formatted date (e.g. "Aug-07") or "Pending" for auto rows. */
  date: string;
  isPending: boolean;
  /** True for the manual, user-maintained Evergreen row. */
  manual: boolean;
  /** ISO backing date (YYYY-MM-DD) for manual rows; null for auto rows. */
  goLiveDate: string | null;
};

export type CampaignStatusSummary = {
  rows: CampaignStatusSummaryRow[];
};

/** True when a campaign gets the manual Evergreen summary row. */
export function isEvergreenSummaryEligible(
  campaignType: string,
  campaignName: string
): boolean {
  const t = `${campaignType} ${campaignName}`.toLowerCase();
  return (
    isItttCampaignType(campaignType) ||
    isGiagCampaignType(campaignType) ||
    isNewcomerCampaignType(campaignType) ||
    t.includes("ittt") ||
    t.includes("giag") ||
    t.includes("newcomer")
  );
}

/** Earliest live go-live date (YYYY-MM-DD) across every cell in a tactic tab. */
export function earliestLiveDateForTab(tab: CampaignStatusTab): string | null {
  let earliest: string | null = null;
  for (const block of tab.blocks) {
    for (const lang of Object.keys(block.cells)) {
      const row = block.cells[lang];
      for (const np of Object.keys(row)) {
        const cell = row[np];
        if (cell?.status === "live" && cell.goLiveDate) {
          // ISO YYYY-MM-DD sorts chronologically as a string.
          if (earliest === null || cell.goLiveDate < earliest) {
            earliest = cell.goLiveDate;
          }
        }
      }
    }
  }
  return earliest;
}

/** Default Evergreen date: first day of the resolved campaign month (ISO). */
export function evergreenDefaultDate(campaignName: string): string {
  return evergreenFirstDayKey(
    resolveEvergreenMonthYear({ campaignName, startDate: null, endDate: null })
  );
}

/** Build the Summary rows in the existing tactic-tab order. */
export function buildCampaignStatusSummary(
  sheet: CampaignStatusSheet
): CampaignStatusSummary {
  const rows: CampaignStatusSummaryRow[] = [];

  if (isEvergreenSummaryEligible(sheet.campaignType, sheet.campaignName)) {
    const iso = evergreenDefaultDate(sheet.campaignName);
    rows.push({
      index: 0,
      tactic: EVERGREEN_SUMMARY_LABEL,
      date: formatCampaignStatusDate(iso),
      isPending: false,
      manual: true,
      goLiveDate: iso,
    });
  }

  for (const tab of sheet.tabs) {
    const earliest = earliestLiveDateForTab(tab);
    rows.push({
      index: 0,
      tactic: summaryTacticLabel(tab.label),
      date: earliest ? formatCampaignStatusDate(earliest) : "Pending",
      isPending: earliest === null,
      manual: false,
      goLiveDate: null,
    });
  }

  rows.forEach((row, i) => {
    row.index = i + 1;
  });

  return { rows };
}
