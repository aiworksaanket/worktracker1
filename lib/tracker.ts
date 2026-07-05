import "server-only";

import { createClient } from "@/lib/supabase/server";

/**
 * Resolves which campaign the Tracker entry route should open.
 *
 * 1. Prefer the latest campaign that has generated tracker items so that
 *    creating an empty campaign never hijacks the Tracker nav link.
 * 2. Fall back to the most recently created campaign.
 * 3. Return null when no campaigns exist (caller redirects to Campaign Builder).
 */
export async function resolveLatestTrackerCampaign(): Promise<string | null> {
  const supabase = await createClient();

  const [{ data: latestItemRow }, { data: latestCampaign }] = await Promise.all([
    supabase
      .from("campaign_tracker_items")
      .select("campaign_id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("campaigns")
      .select("id")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return latestItemRow?.campaign_id ?? latestCampaign?.id ?? null;
}
