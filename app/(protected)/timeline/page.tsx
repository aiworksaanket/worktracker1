import { createClient } from "@/lib/supabase/server";
import { TimelineWorkspace, type TimelineCampaignOption } from "@/components/timeline-workspace";
import type { Campaign, CampaignType } from "@/types/database";

/**
 * Campaign Timeline page.
 *
 * Generates client-ready "In-Market Status" reports from Work Tracker events
 * (campaign_tracker_history). Independent of the Dashboard. Read-only with
 * respect to all operational data — generation never writes anything.
 *
 * This server component only loads the filter options (campaign types and
 * their campaigns). The actual report is generated on demand via a server
 * action when the user clicks "Generate Timeline".
 */
export default async function TimelinePage() {
  const supabase = await createClient();

  const [
    { data: campaignTypes },
    { data: campaigns },
    { data: languages },
    { data: nameplates },
    { data: regions },
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("*")
      .eq("active", true)
      .order("created_at", { ascending: true })
      .returns<CampaignType[]>(),
    supabase
      .from("campaigns")
      .select("id, name, campaign_type, created_at")
      .order("created_at", { ascending: false })
      .returns<Pick<Campaign, "id" | "name" | "campaign_type" | "created_at">[]>(),
    supabase
      .from("languages")
      .select("code")
      .returns<{ code: string }[]>(),
    supabase
      .from("nameplates")
      .select("name")
      .returns<{ name: string }[]>(),
    supabase
      .from("regions")
      .select("name")
      .returns<{ name: string }[]>(),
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
  const validLanguages = (languages ?? []).map((l) => l.code);
  const validNameplates = (nameplates ?? []).map((n) => n.name);
  const validRegions = (regions ?? []).map((r) => r.name);

  return (
    <div className="min-h-screen bg-background">
      {/* ── Sticky top bar ───────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 h-16 border-b border-border bg-card/80 backdrop-blur-md flex items-center px-8">
        <h2 className="text-lg font-bold text-foreground">Campaign Timeline</h2>
      </header>

      <main className="mx-auto max-w-[1100px] px-8 py-8 flex flex-col gap-8">
        <TimelineWorkspace
          campaignTypes={typeNames}
          campaigns={campaignOptions}
          validLanguages={validLanguages}
          validNameplates={validNameplates}
          validRegions={validRegions}
        />
      </main>
    </div>
  );
}
