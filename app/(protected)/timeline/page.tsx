import { Suspense } from "react";
import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";
import { getGlobalLibraries } from "@/lib/data/libraries";
import { PageHeader } from "@/components/page-header";
import { TimelineWorkspace, type TimelineCampaignOption } from "@/components/timeline-workspace";
import type { Campaign, CampaignType } from "@/types/database";

export const metadata: Metadata = {
  title: "Timeline",
};

/**
 * Campaign Timeline page.
 *
 * Loads filter catalogs once (types, campaigns, libraries). Campaign type is
 * selected on the page via the Campaign dropdown — there are no Timeline
 * sub-routes or sidebar children.
 */
export default async function TimelinePage() {
  const supabase = await createClient();

  const [
    { data: campaignTypes },
    { data: campaigns },
    libraries,
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("name")
      .eq("active", true)
      .order("created_at", { ascending: true })
      .returns<Pick<CampaignType, "name">[]>(),
    supabase
      .from("campaigns")
      .select("id, name, campaign_type, created_at")
      .order("created_at", { ascending: false })
      .returns<Pick<Campaign, "id" | "name" | "campaign_type" | "created_at">[]>(),
    getGlobalLibraries(),
  ]);

  const campaignOptions: TimelineCampaignOption[] = (campaigns ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    campaignType: c.campaign_type,
  }));

  // Only surface campaign types that actually have at least one campaign — a
  // timeline can only be generated for types with real campaign data.
  const typesWithCampaigns = new Set(campaignOptions.map((c) => c.campaignType));
  const typeNames = [
    ...(campaignTypes ?? []).map((t) => t.name).filter((n) => typesWithCampaigns.has(n)),
    // legacy types present only on campaigns
    ...[...typesWithCampaigns]
      .filter((n) => !(campaignTypes ?? []).some((t) => t.name === n))
      .sort(),
  ];

  // Library data from DB — used by the validation engine.
  const validLanguages = libraries.languages.map((l) => l.code);
  const validNameplates = libraries.nameplates.map((n) => n.name);
  const validRegions = libraries.regions.map((r) => r.name);

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Campaign Timeline" />

      <main className="mx-auto flex max-w-[1100px] flex-col gap-6 px-8 py-6">
        <Suspense fallback={null}>
          <TimelineWorkspace
            campaignTypes={typeNames}
            campaigns={campaignOptions}
            validLanguages={validLanguages}
            validNameplates={validNameplates}
            validRegions={validRegions}
          />
        </Suspense>
      </main>
    </div>
  );
}
