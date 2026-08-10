import type { Metadata } from "next";

import { CampaignTimelineSettings } from "@/components/settings/campaign-timeline-settings";
import { SettingsSection } from "@/components/settings/settings-section";
import { listCampaignTimelineSettings } from "@/lib/timeline/settings";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Campaign Timeline Settings",
};

export default async function CampaignTimelineSettingsPage() {
  const supabase = await createClient();
  const groups = await listCampaignTimelineSettings(supabase);

  return (
    <SettingsSection
      title="Campaign Timeline settings"
      description="Enable Tactic Summary and/or Evergreen independently for each campaign. Only affects the next Generate for that campaign."
    >
      <CampaignTimelineSettings groups={groups} />
    </SettingsSection>
  );
}
