import type { Metadata } from "next";

import {
  getCampaignStatusSyncState,
  loadCampaignStatusSheet,
} from "@/app/(protected)/campaign-status/actions";
import { CampaignStatusWorkspace } from "@/components/campaign-status/campaign-status-workspace";
import { isAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/types/database";

export const metadata: Metadata = {
  title: "Campaign Status",
};

/**
 * Campaign Status — client spreadsheet report driven by Tracker live dates.
 */
export default async function CampaignStatusPage({
  searchParams,
}: {
  searchParams: Promise<{ campaignId?: string }>;
}) {
  const { campaignId: queryCampaignId } = await searchParams;
  const supabase = await createClient();

  const { data: campaigns } = await supabase
    .from("campaigns")
    .select("id, name, campaign_type, created_at")
    .order("created_at", { ascending: false })
    .returns<Pick<Campaign, "id" | "name" | "campaign_type" | "created_at">[]>();

  const options = (campaigns ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    campaignType: c.campaign_type,
  }));

  const initialCampaignId =
    (queryCampaignId && options.some((c) => c.id === queryCampaignId)
      ? queryCampaignId
      : null) ??
    options[0]?.id ??
    null;

  const [initialLoad, initialSync, admin] = await Promise.all([
    initialCampaignId ? loadCampaignStatusSheet(initialCampaignId) : null,
    initialCampaignId ? getCampaignStatusSyncState(initialCampaignId) : null,
    isAdmin(),
  ]);

  return (
    <CampaignStatusWorkspace
      campaigns={options}
      initialCampaignId={initialCampaignId}
      initialSheet={initialLoad?.ok ? initialLoad.sheet : null}
      initialError={
        initialLoad && !initialLoad.ok ? initialLoad.error : null
      }
      isAdmin={admin}
      initialSyncState={
        initialSync && initialSync.ok ? initialSync.state : null
      }
    />
  );
}
