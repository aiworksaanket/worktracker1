import "server-only";

import { cache } from "react";

import { createClient } from "@/lib/supabase/server";
import { listVisiblePacingViews } from "@/lib/pacing/visibility";

export type SidebarSubItemData = {
  label: string;
  href: string;
  /** Stable key for active matching (e.g. campaign type name, slug, or campaign id). */
  key: string;
};

/** One campaign under a Tracker type group. */
export type SidebarCampaignItem = {
  id: string;
  name: string;
  href: string;
};

/**
 * Campaign type → campaigns for Tracker nav.
 * Sidebar renders this flat today (one item per type); nested folders later.
 */
export type SidebarCampaignGroup = {
  /** Campaign type name from DB (data-driven; never hardcoded). */
  typeName: string;
  /** Newest-first; flat nav links to campaigns[0]. */
  campaigns: SidebarCampaignItem[];
};

/**
 * Sidebar navigation payload.
 *
 * Modules are listed explicitly so future sections (Reports, Administration,
 * Settings) can be added without reshaping the Tracker hierarchy.
 */
export type SidebarNavData = {
  dashboard: SidebarSubItemData[];
  pacing: SidebarSubItemData[];
  /** Tracker module: types → campaigns (flat UI today; nested-ready data). */
  campaignGroups: SidebarCampaignGroup[];
  /** Always empty — Timeline campaign type is chosen on-page. */
  timeline: SidebarSubItemData[];
  builder: SidebarSubItemData[];
  /**
   * Reserved for a future Administration module (Users, Roles, Visibility…).
   * Empty today — the sidebar renders this section only when populated.
   */
  administration: SidebarSubItemData[];
};

/**
 * Loads submenu targets for the app sidebar.
 *
 * What: Deduped per-request via React `cache()`; one campaigns query, grouped
 * in memory by campaign_type.
 * Why: Layout streams page content in parallel with sidebar catalogs.
 * Impact: High when combined with Suspense in the protected layout.
 */
export const loadSidebarNavData = cache(async (): Promise<SidebarNavData> => {
  const supabase = await createClient();

  const [{ data: campaignTypeRows }, { data: allCampaigns }, visiblePacingViews] =
    await Promise.all([
      supabase
        .from("campaign_types")
        .select("name, active")
        .order("created_at", { ascending: true }),
      supabase
        .from("campaigns")
        .select("id, name, campaign_type, status, start_date, created_at")
        .order("created_at", { ascending: false }),
      listVisiblePacingViews(supabase),
    ]);

  const activeTypeNames = (campaignTypeRows ?? [])
    .filter((t) => t.active)
    .map((t) => t.name);
  const knownTypeNames = new Set((campaignTypeRows ?? []).map((t) => t.name));
  const inactiveTypeNames = new Set(
    (campaignTypeRows ?? []).filter((t) => !t.active).map((t) => t.name)
  );

  const typesWithActiveCampaign = new Set<string>();
  const campaignsByType = new Map<
    string,
    { id: string; name: string; start_date: string | null; created_at: string }[]
  >();

  for (const c of allCampaigns ?? []) {
    // Dashboard scopes: active campaign + active type (same gates as Dashboard).
    if (c.status === "active" && !inactiveTypeNames.has(c.campaign_type)) {
      typesWithActiveCampaign.add(c.campaign_type);
    }
    const list = campaignsByType.get(c.campaign_type) ?? [];
    list.push({
      id: c.id,
      name: c.name,
      start_date: c.start_date,
      created_at: c.created_at,
    });
    campaignsByType.set(c.campaign_type, list);
  }

  // Tracker order: active types first, then any other types that have campaigns.
  const seenActiveTypes = new Set(activeTypeNames);
  const orderedTypeNames = [
    ...activeTypeNames.filter((name) => campaignsByType.has(name)),
    ...[...campaignsByType.keys()]
      .filter((n) => !seenActiveTypes.has(n))
      .sort((a, b) => a.localeCompare(b)),
  ];

  // Dashboard submenu: never list deactivated types.
  const dashboardTypes = [
    ...activeTypeNames.filter((name) => typesWithActiveCampaign.has(name)),
    ...[...typesWithActiveCampaign]
      .filter((n) => !knownTypeNames.has(n))
      .sort(),
  ];

  // Dashboard scopes are campaign types (not individual campaigns).
  // Use the real type name — never pacing “ITTT July” remapping.
  const dashboard: SidebarSubItemData[] = [
    { label: "Overall", href: "/dashboard", key: "overall" },
    ...dashboardTypes.map((name) => ({
      label: name,
      href: `/dashboard?type=${encodeURIComponent(name)}`,
      key: name,
    })),
  ];

  const pacing: SidebarSubItemData[] = visiblePacingViews.map((view) => ({
    label: view.label,
    href: `/pacing/${view.slug}`,
    key: view.slug,
  }));

  const campaignGroups: SidebarCampaignGroup[] = orderedTypeNames.map(
    (typeName) => {
      const campaigns = [...(campaignsByType.get(typeName) ?? [])].sort(
        (a, b) => {
          // Prefer start_date desc when both set; else created_at desc (query order).
          if (a.start_date && b.start_date && a.start_date !== b.start_date) {
            return a.start_date < b.start_date ? 1 : -1;
          }
          if (a.start_date && !b.start_date) return -1;
          if (!a.start_date && b.start_date) return 1;
          return a.created_at < b.created_at ? 1 : -1;
        }
      );

      return {
        typeName,
        campaigns: campaigns.map((c) => ({
          id: c.id,
          name: c.name,
          href: `/campaigns/${c.id}`,
        })),
      };
    }
  );

  const timeline: SidebarSubItemData[] = [];

  const builder: SidebarSubItemData[] = [
    { label: "Campaign Builder", href: "/campaign-builder", key: "builder" },
    {
      label: "Nameplates List",
      href: "/campaign-builder/nameplates",
      key: "nameplates",
    },
  ];

  // Future Administration module — keep empty until product builds it.
  const administration: SidebarSubItemData[] = [];

  return {
    dashboard,
    pacing,
    campaignGroups,
    timeline,
    builder,
    administration,
  };
});
