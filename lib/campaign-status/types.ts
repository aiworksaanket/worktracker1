/**
 * Campaign Status sheet — spreadsheet-style client report over Tracker data.
 */

export type CampaignStatusColorBand =
  | "green"
  | "yellow"
  | "orange"
  | "red"
  | "pending";

export type CampaignStatusCell = {
  /** Tracker item ids represented by this cell (multiple when regions are combined). */
  itemIds: string[];
  /** YYYY-MM-DD when live; null when pending / approval_pending. */
  goLiveDate: string | null;
  /** Display value: "Jul-10" or "Pending". */
  display: string;
  colorBand: CampaignStatusColorBand;
  status: "pending" | "approval_pending" | "live";
};

export type CampaignStatusBlock = {
  id: string;
  /** e.g. CEN (OTDA) - Display */
  title: string;
  regionParent: string | null;
  regionLeaves: string[];
  tacticId: string;
  tacticName: string;
  variant: string;
  nameplateColumns: string[];
  languageRows: string[];
  /** languageCode → nameplateName → cell */
  cells: Record<string, Record<string, CampaignStatusCell>>;
};

export type CampaignStatusTab = {
  tacticId: string;
  tacticName: string;
  /** Tab label shown in UI / Excel sheet name. */
  label: string;
  blocks: CampaignStatusBlock[];
};

export type CampaignStatusSheet = {
  campaignId: string;
  campaignName: string;
  campaignType: string;
  readOnly: boolean;
  tabs: CampaignStatusTab[];
};

export type CampaignStatusLegendItem = {
  band: CampaignStatusColorBand;
  label: string;
  description: string;
};
