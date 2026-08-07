import type {
  CampaignStatusColorBand,
  CampaignStatusLegendItem,
} from "@/lib/campaign-status/types";

/** Day-of-month → color band (matches client Google Sheet rules). */
export function colorBandForDay(day: number): CampaignStatusColorBand {
  if (day >= 1 && day <= 12) return "green";
  if (day >= 13 && day <= 16) return "yellow";
  if (day >= 17 && day <= 19) return "orange";
  if (day >= 20 && day <= 31) return "red";
  return "pending";
}

export function colorBandForGoLiveDate(
  goLiveDate: string | null
): CampaignStatusColorBand {
  if (!goLiveDate) return "pending";
  const match = goLiveDate.match(/^\d{4}-\d{2}-(\d{2})$/);
  if (!match) return "pending";
  return colorBandForDay(Number(match[1]));
}

/** Tailwind classes for sheet cells (light pastel fills like the Google Sheet). */
export const CAMPAIGN_STATUS_CELL_CLASS: Record<CampaignStatusColorBand, string> =
  {
    green: "bg-emerald-100 text-foreground",
    yellow: "bg-amber-100 text-foreground",
    orange: "bg-orange-200 text-foreground",
    red: "bg-red-200 text-foreground",
    pending: "bg-muted text-muted-foreground",
  };

/** Excel ARGB fills (no #). */
export const CAMPAIGN_STATUS_EXCEL_FILL: Record<CampaignStatusColorBand, string> =
  {
    green: "FFC6EFCE",
    yellow: "FFFFEB9C",
    orange: "FFF8CBAD",
    red: "FFFFC7CE",
    pending: "FFF2F2F2",
  };

/** Matches app button/primary red (`--primary` / #8b0000). */
export const CAMPAIGN_STATUS_HEADER_FILL = "FF8B0000";
export const CAMPAIGN_STATUS_COLUMN_HEADER_FILL = "FF1A1A1A";

/** Matches client Google Sheet legend copy (vertical table). */
export const CAMPAIGN_STATUS_LEGEND: CampaignStatusLegendItem[] = [
  {
    band: "green",
    label: "Green",
    description: "Live between 1 - 12",
  },
  {
    band: "yellow",
    label: "Yellow",
    description: "Live between 13 - 16",
  },
  {
    band: "orange",
    label: "Orange",
    description: "Live between 17 - 19",
  },
  {
    band: "red",
    label: "Red",
    description: "Live between 20 - 31",
  },
  {
    band: "pending",
    label: "Grey",
    description: "Pending",
  },
];

/** Mint header fill for the Legend title row (client sheet). */
export const CAMPAIGN_STATUS_LEGEND_HEADER_FILL = "FFC6EFCE";
