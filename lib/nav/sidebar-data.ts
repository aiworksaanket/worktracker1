import "server-only";

import { createClient } from "@/lib/supabase/server";
import {
  PACING_VIEW_CAMPAIGN_TYPE,
  PACING_VIEW_LABELS,
  PACING_VIEW_SLUGS,
} from "@/lib/pacing/constants";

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
  timeline: SidebarSubItemData[];
  builder: SidebarSubItemData[];
};

/** Prefer pacing display labels (ITTT July) when the DB type maps to a pacing view. */
export function campaignTypeNavLabel(typeName: string): string {
  const slug = Object.entries(PACING_VIEW_CAMPAIGN_TYPE).find(
    ([, name]) => name === typeName
  )?.[0];
  if (slug && PACING_VIEW_LABELS[slug]) return PACING_VIEW_LABELS[slug];
  return typeName;
}

/**
 * Loads submenu targets for the app sidebar.
 * Reuses the same campaign-type → latest-campaign resolution as Tracker page tabs.
 */
export async function loadSidebarNavData(): Promise<SidebarNavData> {
  const supabase = await createClient();

  const [
    { data: activeCampaignTypes },
    { data: allCampaignsForTypes },
    { data: activeCampaigns },
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("name")
      .eq("active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("campaigns")
      .select("id, campaign_type")
      .order("created_at", { ascending: false }),
    supabase
      .from("campaigns")
      .select("campaign_type")
      .eq("status", "active"),
  ]);

  const latestCampaignByType = new Map<string, string>();
  for (const c of allCampaignsForTypes ?? []) {
    if (!latestCampaignByType.has(c.campaign_type)) {
      latestCampaignByType.set(c.campaign_type, c.id);
    }
  }

  const typesWithAnyCampaign = (activeCampaignTypes ?? [])
    .map((t) => t.name)
    .filter((name) => latestCampaignByType.has(name));

  const typesWithActive = new Set(
    (activeCampaigns ?? []).map((c) => c.campaign_type)
  );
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

  const timeline: SidebarSubItemData[] = typesWithAnyCampaign.map((name) => ({
    label: campaignTypeNavLabel(name),
    href: `/timeline?type=${encodeURIComponent(name)}`,
    key: name,
  }));

  const builder: SidebarSubItemData[] = [
    { label: "Campaign Builder", href: "/campaign-builder", key: "builder" },
    {
      label: "Nameplates List",
      href: "/campaign-builder/nameplates",
      key: "nameplates",
    },
  ];

  return { dashboard, pacing, tracker, timeline, builder };
}
