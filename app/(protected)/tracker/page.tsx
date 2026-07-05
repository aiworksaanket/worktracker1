import { redirect } from "next/navigation";

import { resolveLatestTrackerCampaign } from "@/lib/tracker";

/**
 * Stable Tracker entry route. Resolves the latest campaign server-side and
 * redirects — same rules previously applied in the protected layout.
 */
export default async function TrackerEntryPage() {
  const campaignId = await resolveLatestTrackerCampaign();

  if (campaignId) {
    redirect(`/campaigns/${campaignId}`);
  }

  redirect("/campaign-builder");
}
