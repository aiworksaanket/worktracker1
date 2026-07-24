import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { isCampaignVisibleOnDashboard } from "@/lib/campaign-visibility";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

export type DashboardCampaign = {
  id: string;
  name: string;
  campaign_type: string;
  status: string;
};

/**
 * Campaigns that contribute to Overall Dashboard aggregations.
 *
 * Both gates must pass (single reporting visibility rule):
 * 1. `campaigns.status === 'active'` (Inactive/locked & Archived excluded)
 * 2. Matching `campaign_types.active === true` when a type row exists
 *    (Campaign Builder "Deactivate" sets this — without it, type Inactive
 *    was ignored while campaign rows stayed `active`)
 *
 * Tracker / Builder still load campaigns independently and are unaffected.
 */
export async function loadDashboardCampaigns(
  supabase: DbClient
): Promise<DashboardCampaign[]> {
  const [{ data: campaigns }, { data: types }] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, name, campaign_type, status")
      .order("created_at", { ascending: false }),
    supabase.from("campaign_types").select("name, active"),
  ]);

  const typeActiveByName = new Map(
    (types ?? []).map((t) => [t.name, t.active] as const)
  );

  return (campaigns ?? []).filter((c) => {
    if (!isCampaignVisibleOnDashboard(c.status)) return false;
    const typeActive = typeActiveByName.get(c.campaign_type);
    // Legacy campaigns with no campaign_types row remain eligible.
    if (typeActive === undefined) return true;
    return typeActive === true;
  });
}
