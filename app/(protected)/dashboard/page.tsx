import { Suspense } from "react";
import type { Metadata } from "next";

import { createClient } from "@/lib/supabase/server";
import { fetchAllPages } from "@/lib/supabase/fetch-all";
import { loadDashboardCampaigns } from "@/lib/data/dashboard-campaigns";
import { DashboardClient } from "@/components/dashboard-client";
import {
  normalizeStatus,
  isPendingCreativeWork,
  type DashItem,
  type TrendCount,
} from "@/lib/dashboard-stats";
import { loadPacingDashboardSummaries } from "@/lib/pacing/dashboard-summary";
import type {
  PendingCreativeDetail,
  TypeRegionMeta,
} from "@/lib/pending-creative-requirements";

export const metadata: Metadata = {
  title: "Dashboard",
};

// ── Local DB row types ────────────────────────────────────────────────────────

type CampaignTypeRow = { id: string; name: string };
type TypeRegionRow = {
  campaign_type_id: string;
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
};
type StructureRow = {
  id: string;
  campaign_id: string;
  region_name: string;
  tactic_id: string;
  tactics: { name: string } | null;
};
type ItemRow = {
  id: string;
  campaign_structure_id: string;
  status: string;
  nameplate_id: string;
  language_id: string;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
};
type HistoryRow = { campaign_id: string; created_at: string };

/** Preferred tactic ordering for the overview rows + matrix columns. */
const PREFERRED_TACTIC_ORDER = ["Demand Gen", "Display", "YouTube", "Social", "3P Tags"];

/** Eastern Canada day key (YYYY-MM-DD) — matches the Timeline convention. */
function easternDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

// ── Page ──────────────────────────────────────────────────────────────────────

/**
 * Dashboard data is scope-agnostic: dashboard-visible campaigns load once.
 * The client reads `?type=` via useSearchParams and filters instantly — so
 * switching Overall / ITTT / Newcomer does NOT re-run this server fetch.
 */
export default async function DashboardPage() {
  const supabase = await createClient();

  // ── Round 1: dashboard-visible campaigns (centralized helper) ─────────────
  // Excludes Inactive campaign status AND deactivated campaign types.
  const [campaigns, { data: dbCampaignTypes }, { data: typeRegions }] =
    await Promise.all([
      loadDashboardCampaigns(supabase),
      supabase
        .from("campaign_types")
        .select("id, name")
        .eq("active", true)
        .order("created_at", { ascending: true })
        .returns<CampaignTypeRow[]>(),
      supabase
        .from("campaign_type_regions")
        .select("campaign_type_id, region_name, parent_region_name, sort_order")
        .returns<TypeRegionRow[]>(),
    ]);

  const { data: allCampaignTypeRows } = await supabase
    .from("campaigns")
    .select("campaign_type");
  const knownCampaignTypes = [
    ...new Set((allCampaignTypeRows ?? []).map((c) => c.campaign_type)),
  ];

  const pacingSummaries = await loadPacingDashboardSummaries(supabase, {
    activeCampaignTypes: campaigns.map((c) => c.campaign_type),
    knownCampaignTypes,
  });

  // Selector order: DB campaign_types order (with ≥1 active campaign), then
  // legacy types present only on campaigns, sorted alphabetically.
  const typesWithCampaigns = new Set(campaigns.map((c) => c.campaign_type));
  const dbTypeNames = (dbCampaignTypes ?? []).map((t) => t.name);
  const seenDbNames = new Set(dbTypeNames);
  const types = [
    ...dbTypeNames.filter((name) => typesWithCampaigns.has(name)),
    ...[...typesWithCampaigns].filter((n) => !seenDbNames.has(n)).sort(),
  ];

  if (campaigns.length === 0) {
    return (
      <Suspense fallback={null}>
        <DashboardClient
          types={types}
          items={[]}
          pendingDetails={[]}
          regionMeta={[]}
          trendCounts={[]}
          tacticOrder={PREFERRED_TACTIC_ORDER}
          regionOrder={[]}
          pacingSummaries={pacingSummaries}
        />
      </Suspense>
    );
  }

  // ── Region rollup maps (leaf → parent), keyed per campaign type ────────────
  const typeNameById = new Map((dbCampaignTypes ?? []).map((t) => [t.id, t.name]));
  const parentByTypeLeaf = new Map<string, string>(); // `${type}\0${leaf}` → parent
  const bucketMinOrder = new Map<string, number>(); // region bucket → min sort_order
  for (const r of typeRegions ?? []) {
    const typeName = typeNameById.get(r.campaign_type_id);
    const bucket = r.parent_region_name ?? r.region_name;
    if (typeName) {
      if (r.parent_region_name) {
        parentByTypeLeaf.set(`${typeName}\u0000${r.region_name}`, r.parent_region_name);
      }
    }
    const prev = bucketMinOrder.get(bucket);
    if (prev === undefined || r.sort_order < prev) bucketMinOrder.set(bucket, r.sort_order);
  }

  const typeByCampaign = new Map(campaigns.map((c) => [c.id, c.campaign_type]));

  // ── Round 2: structures for active campaigns ───────────────────────────────
  const campaignIds = campaigns.map((c) => c.id);
  const { data: structures } = await supabase
    .from("campaign_structures")
    .select("id, campaign_id, region_name, tactic_id, tactics(name)")
    .in("campaign_id", campaignIds)
    .returns<StructureRow[]>();

  const structById = new Map<
    string,
    { type: string; bucket: string; leafRegion: string; tactic: string }
  >();
  for (const s of structures ?? []) {
    const type = typeByCampaign.get(s.campaign_id) ?? "";
    const bucket =
      parentByTypeLeaf.get(`${type}\u0000${s.region_name}`) ?? s.region_name;
    structById.set(s.id, {
      type,
      bucket,
      leafRegion: s.region_name,
      tactic: s.tactics?.name ?? s.tactic_id,
    });
  }

  const regionMeta: TypeRegionMeta[] = (typeRegions ?? [])
    .map((r) => {
      const type = typeNameById.get(r.campaign_type_id);
      if (!type) return null;
      return {
        type,
        regionName: r.region_name,
        parentRegion: r.parent_region_name,
        sortOrder: r.sort_order,
      };
    })
    .filter((r): r is TypeRegionMeta => r !== null);

  const structureIds = [...structById.keys()];

  // ── Round 3: tracker items + go-live history (parallel) ────────────────────
  // Tracker items must be paginated: PostgREST silently caps unpaged SELECTs
  // at ~1000 rows. With multiple campaigns this under-counts Dashboard totals
  // (e.g. 1192 real rows → 1000 loaded → one type appears short by ~192).
  const [{ data: trackerItems, error: trackerError }, { data: history }] =
    await Promise.all([
      structureIds.length > 0
        ? fetchAllPages<ItemRow>((from, to) =>
            supabase
              .from("campaign_tracker_items")
              .select(
                "id, campaign_structure_id, status, nameplate_id, language_id, nameplates(name), languages(code)"
              )
              .in("campaign_structure_id", structureIds)
              .order("id", { ascending: true })
              .range(from, to)
              .returns<ItemRow[]>()
          )
        : Promise.resolve({ data: [] as ItemRow[], error: null }),
      supabase
        .from("campaign_tracker_history")
        .select("campaign_id, created_at")
        .in("campaign_id", campaignIds)
        .eq("new_status", "live")
        .returns<HistoryRow[]>(),
    ]);

  if (trackerError) {
    console.error("[dashboard] failed to load tracker items", trackerError);
  }

  console.info("[dashboard] aggregation scope", {
    campaigns: campaigns.map((c) => c.name),
    structureCount: structureIds.length,
    trackerItemCount: trackerItems.length,
  });

  // ── Flatten tracker items into DashItem[] + pending creative detail rows ───
  const items: DashItem[] = [];
  const pendingDetails: PendingCreativeDetail[] = [];
  for (const it of trackerItems ?? []) {
    const s = structById.get(it.campaign_structure_id);
    if (!s) continue;
    const status = normalizeStatus(it.status);
    items.push({
      type: s.type,
      regionParent: s.bucket,
      tactic: s.tactic,
      status,
    });
    if (isPendingCreativeWork(status)) {
      pendingDetails.push({
        type: s.type,
        regionParent: s.bucket,
        subRegion: s.leafRegion,
        tactic: s.tactic,
        nameplate: it.nameplates?.name ?? it.nameplate_id,
        languageCode: it.languages?.code ?? it.language_id,
      });
    }
  }

  // ── Pre-aggregate go-live history into (type, day) counts ──────────────────
  const trendMap = new Map<string, number>(); // `${type}\0${day}` → count
  for (const h of history ?? []) {
    const type = typeByCampaign.get(h.campaign_id);
    if (!type) continue;
    const key = `${type}\u0000${easternDayKey(h.created_at)}`;
    trendMap.set(key, (trendMap.get(key) ?? 0) + 1);
  }
  const trendCounts: TrendCount[] = [...trendMap.entries()].map(([k, count]) => {
    const [type, day] = k.split("\u0000");
    return { type, day, count };
  });

  // ── Region ordering (bucket → min template sort_order, then alpha) ─────────
  const regionOrder = [...bucketMinOrder.entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
    .map(([bucket]) => bucket);

  return (
    <Suspense fallback={null}>
      <DashboardClient
        types={types}
        items={items}
        pendingDetails={pendingDetails}
        regionMeta={regionMeta}
        trendCounts={trendCounts}
        tacticOrder={PREFERRED_TACTIC_ORDER}
        regionOrder={regionOrder}
        pacingSummaries={pacingSummaries}
      />
    </Suspense>
  );
}
