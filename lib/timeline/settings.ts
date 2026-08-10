import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  CampaignTimelineSettingsGroup,
  CampaignTimelineSettingsRow,
} from "@/lib/timeline/settings-types";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

/** Load all campaigns for Settings → Campaign Timeline (grouped by type). */
export async function listCampaignTimelineSettings(
  supabase: DbClient
): Promise<CampaignTimelineSettingsGroup[]> {
  const { data, error } = await supabase
    .from("campaigns")
    .select(
      "id, name, campaign_type, include_tactic_summary, include_evergreen, created_at"
    )
    .order("campaign_type", { ascending: true })
    .order("created_at", { ascending: false });

  if (error || !data) {
    return [];
  }

  const rows: CampaignTimelineSettingsRow[] = data.map((row) => ({
    id: row.id,
    name: row.name,
    campaign_type: row.campaign_type,
    include_tactic_summary: row.include_tactic_summary === true,
    include_evergreen: row.include_evergreen === true,
    created_at: row.created_at,
  }));

  const byType = new Map<string, CampaignTimelineSettingsRow[]>();
  for (const row of rows) {
    const list = byType.get(row.campaign_type) ?? [];
    list.push(row);
    byType.set(row.campaign_type, list);
  }

  return [...byType.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([campaignType, campaigns]) => ({ campaignType, campaigns }));
}
