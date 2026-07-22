import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import {
  PACING_VIEW_LABELS,
  PACING_VIEW_SLUGS,
} from "@/lib/pacing/constants";
import { campaignTypeNavLabel } from "@/lib/campaign-type-label";

export type SidebarSubItemData = {
  label: string;
  href: string;
  /** Stable key for active matching (e.g. campaign type name or view slug). */
  key: string;
};

export type SidebarNavData = {
  dashboard: SidebarSubItemData[];
  pacing: SidebarSubItemData[];
  tracker: SidebarSubItemData[];
  /** Always empty — Timeline has no submenu; campaign type is chosen on-page. */
  timeline: SidebarSubItemData[];
  builder: SidebarSubItemData[];
};

export { campaignTypeNavLabel } from "@/lib/campaign-type-label";

/**
 * Loads submenu targets for the app sidebar.
 *
 * What: Deduped per-request via React `cache()`; one campaigns query instead of two.
 * Why: Layout previously blocked page streaming on fresh catalog fetches every nav.
 * Impact: High when combined with Suspense in the protected layout.
 *
 * Note: Cross-request Data Cache is intentionally avoided — Supabase server
 * clients require `cookies()`, which cannot run inside `unstable_cache`.
 */
export const loadSidebarNavData = cache(async (): Promise<SidebarNavData> => {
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
        .select("id, campaign_type, status")
        .order("created_at", { ascending: false }),
    ]);

  const latestCampaignByType = new Map<string, string>();
  const typesWithActive = new Set<string>();
  for (const c of allCampaigns ?? []) {
    if (!latestCampaignByType.has(c.campaign_type)) {
      latestCampaignByType.set(c.campaign_type, c.id);
    }
    if (c.status === "active") {
      typesWithActive.add(c.campaign_type);
    }
  }

  const typesWithAnyCampaign = (activeCampaignTypes ?? [])
    .map((t) => t.name)
    .filter((name) => latestCampaignByType.has(name));

  const dbTypeNames = (activeCampaignTypes ?? []).map((t) => t.name);
  const seen = new Set(dbTypeNames);
  const dashboardTypes = [
    ...dbTypeNames.filter((name) => typesWithActive.has(name)),
    ...[...typesWithActive].filter((n) => !seen.has(n)).sort(),
  ];

  const dashboard: SidebarSubItemData[] = [
    { label: "Overall", href: "/dashboard", key: "overall" },
    ...dashboardTypes.map((name) => ({
      label: campaignTypeNavLabel(name),
      href: `/dashboard?type=${encodeURIComponent(name)}`,
      key: name,
    })),
  ];

  const pacing: SidebarSubItemData[] = PACING_VIEW_SLUGS.map((slug) => ({
    label: PACING_VIEW_LABELS[slug] ?? slug,
    href: `/pacing/${slug}`,
    key: slug,
  }));

  const tracker: SidebarSubItemData[] = typesWithAnyCampaign.map((name) => ({
    label: campaignTypeNavLabel(name),
    href: `/campaigns/${latestCampaignByType.get(name)}`,
    key: name,
  }));

  // Timeline is a single page; campaign type is selected in the page dropdown.
  const timeline: SidebarSubItemData[] = [];

  const builder: SidebarSubItemData[] = [
    { label: "Campaign Builder", href: "/campaign-builder", key: "builder" },
    {
      label: "Nameplates List",
      href: "/campaign-builder/nameplates",
      key: "nameplates",
    },
  ];

  return { dashboard, pacing, tracker, timeline, builder };
});
