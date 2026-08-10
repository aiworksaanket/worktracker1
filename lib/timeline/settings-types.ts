/** One campaign row for Settings → Campaign Timeline. */
export type CampaignTimelineSettingsRow = {
  id: string;
  name: string;
  campaign_type: string;
  include_tactic_summary: boolean;
  include_evergreen: boolean;
  created_at: string;
};

/** Campaigns grouped by type for the settings UI. */
export type CampaignTimelineSettingsGroup = {
  campaignType: string;
  campaigns: CampaignTimelineSettingsRow[];
};
