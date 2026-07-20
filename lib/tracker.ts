import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Resolves which campaign the Tracker entry route should open.
 *
 * Matches sidebar Tracker order: first active campaign type (by created_at)
 * that has a campaign, then that type's latest campaign. Falls back to the
 * most recently created campaign, or null when none exist.
 */
export async function resolveLatestTrackerCampaign(): Promise<string | null> {
  const supabase = await createClient();

  const [{ data: activeCampaignTypes }, { data: allCampaigns }] =
    await Promise.all([
      supabase
        .from("campaign_types")
        .select("name")
        .eq("active", true)
        .order("created_at", { ascending: true }),
      supabase
        .from("campaigns")
        .select("id, campaign_type")
        .order("created_at", { ascending: false }),
    ]);

  const latestCampaignByType = new Map<string, string>();
  for (const c of allCampaigns ?? []) {
    if (!latestCampaignByType.has(c.campaign_type)) {
      latestCampaignByType.set(c.campaign_type, c.id);
    }
  }

  for (const type of activeCampaignTypes ?? []) {
    const campaignId = latestCampaignByType.get(type.name);
    if (campaignId) return campaignId;
  }

  return allCampaigns?.[0]?.id ?? null;
}
