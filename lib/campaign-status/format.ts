import { colorBandForGoLiveDate } from "@/lib/campaign-status/colors";
import type { CampaignStatusCell } from "@/lib/campaign-status/types";
import { DEFAULT_VARIANT } from "@/lib/variants";

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/** Format YYYY-MM-DD → Jul-10 (Google Sheet style). */
export function formatCampaignStatusDate(isoDate: string): string {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return isoDate;
  return `${MONTH_SHORT[month - 1]}-${String(day).padStart(2, "0")}`;
}

export function buildCampaignStatusCell(
  itemIds: string[],
  status: "pending" | "approval_pending" | "live",
  goLiveDate: string | null
): CampaignStatusCell {
  const isLive = status === "live" && Boolean(goLiveDate);
  return {
    itemIds,
    goLiveDate: isLive ? goLiveDate : null,
    display: isLive ? formatCampaignStatusDate(goLiveDate!) : "Pending",
    colorBand: isLive ? colorBandForGoLiveDate(goLiveDate) : "pending",
    status,
  };
}

/** Tactic label used after the region prefix in block titles. */
export function tacticTitleSegment(tacticName: string, variant: string): string {
  switch (tacticName) {
    case "Display":
      return "Display";
    case "Demand Gen":
      return "Demand Gen";
    case "Social":
      if (variant && variant !== DEFAULT_VARIANT) {
        return `Social ${variant}`;
      }
      return "Social";
    case "YouTube":
      return "Youtube";
    case "3P Tags":
      return "3P Tags";
    default:
      return tacticName;
  }
}

/** UI / Excel tab label for a tactic. */
export function tacticTabLabel(tacticName: string): string {
  switch (tacticName) {
    case "Display":
      return "Offer Display Banners";
    case "Demand Gen":
      return "Demand Gen";
    case "Social":
      return "Social";
    case "YouTube":
      return "Videos (YouTube)";
    case "3P Tags":
      return "3rd Party Tags";
    default:
      return tacticName;
  }
}

/**
 * Block title for the status sheet:
 * - region + sub-region: CEN (OTDA) - Display
 * - region only (combined / standalone): PRA - Display, ATL - Display
 * Demand Gen / Social / Youtube never append "Offer".
 */
export function buildBlockTitle(opts: {
  regionParent: string | null;
  regionLeaf: string;
  combined: boolean;
  tacticName: string;
  variant: string;
}): string {
  const segment = tacticTitleSegment(opts.tacticName, opts.variant);
  // Combined parents (e.g. PRA) and standalone leaves have no sub-region in the title.
  if (opts.combined && opts.regionParent) {
    return `${opts.regionParent} - ${segment}`;
  }
  if (opts.regionParent) {
    return `${opts.regionParent} (${opts.regionLeaf}) - ${segment}`;
  }
  return `${opts.regionLeaf} - ${segment}`;
}
