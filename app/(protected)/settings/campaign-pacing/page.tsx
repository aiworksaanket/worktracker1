import type { Metadata } from "next";

import { CampaignPacingSettings } from "@/components/settings/campaign-pacing-settings";
import { SettingsSection } from "@/components/settings/settings-section";
import { listPacingViewsForSettings } from "@/lib/pacing/visibility";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Campaign Pacing Settings",
};

export default async function CampaignPacingSettingsPage() {
  const supabase = await createClient();
  const views = await listPacingViewsForSettings(supabase);

  return (
    <SettingsSection
      title="Campaign Pacing settings"
      description="Edit display names for the sidebar, Dashboard pacing cards, and Campaign Pacing pages. Use Show Pacing to hide a view on the Dashboard and in Campaign Pacing — sync and stored data are unchanged."
    >
      <CampaignPacingSettings views={views} />
    </SettingsSection>
  );
}
