import { redirect } from "next/navigation";

import { resolveLatestTrackerCampaign } from "@/lib/tracker";

/**
 * Stable Tracker entry route. Resolves the first campaign-type's latest
 * campaign (sidebar order, e.g. ITTT July) and redirects there.
 */
export default async function TrackerEntryPage() {
  const campaignId = await resolveLatestTrackerCampaign();

  if (campaignId) {
    redirect(`/campaigns/${campaignId}`);
  }

  redirect("/campaign-builder");
}
