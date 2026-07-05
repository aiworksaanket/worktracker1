"use server";

import { unstable_noStore as noStore } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { goLiveDateToIso } from "@/lib/go-live-date";
import {
  buildTimelineReport,
  formatCampaignLabelWithYear,
  nameplateLangConfigKey,
  resolveCampaignYear,
  type Coverage,
  type TimelineEvent,
  type TimelineReport,
} from "@/lib/timeline";

/**
 * Campaign Timeline server actions.
 *
 * The Timeline is generated *dynamically* on every Generate click from fresh
 * `campaign_tracker_items` status plus each item's stored `go_live_date`.
 * Items that were moved back to pending are excluded even if they were live
 * in the past. Nothing here mutates Tracker / Structure / History data —
 * it is read-only.
 *
 * Region / Tactic are resolved by joining campaign_tracker_items
 * → campaign_structures (region_name, tactic_id). Region parent / ordering
 * come from the campaign-type template (campaign_type_regions).
 *
 * "Fully Live by X" vs "X onwards" needs the TOTAL number of tracker items per
 * (tactic, region) and how many have reached the target status — so we also
 * load every tracker item for the in-scope structures (coverage).
 */

export type TimelineFilters = {
  campaignType: string;
  /** Specific campaign id, or null to include every campaign of the type. */
  campaignId: string | null;
  /** Inclusive date range (YYYY-MM-DD), or null for no bound. */
  startDate: string | null;
  endDate: string | null;
};

export type GenerateTimelineResult =
  | { ok: true; report: TimelineReport; eventCount: number }
  | { ok: false; error: string };

// ── Internal row shapes ──────────────────────────────────────────────────────

type StructureRow = {
  id: string;
  campaign_id: string;
  region_name: string;
  tactic_id: string;
  tactics: { name: string } | null;
};
type ItemRow = {
  id: string;
  campaign_id: string;
  campaign_structure_id: string;
  status: string;
  go_live_date: string | null;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
};

export async function generateTimeline(
  filters: TimelineFilters
): Promise<GenerateTimelineResult> {
  noStore();

  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Not authenticated." };

    // Timeline always reports live in-market status.
    const status = "live";

    // 1. Resolve campaigns in scope.
    let campaignQuery = supabase
      .from("campaigns")
      .select("id, name, campaign_type, start_date, end_date");
    if (filters.campaignId) {
      campaignQuery = campaignQuery.eq("id", filters.campaignId);
    } else if (filters.campaignType) {
      campaignQuery = campaignQuery.eq("campaign_type", filters.campaignType);
    }
    const { data: campaigns, error: campErr } = await campaignQuery.returns<
      {
        id: string;
        name: string;
        campaign_type: string;
        start_date: string | null;
        end_date: string | null;
      }[]
    >();
    if (campErr) return { ok: false, error: campErr.message };
    if (!campaigns || campaigns.length === 0) {
      return { ok: false, error: "No campaigns match the selected filters." };
    }

    const campaignById = new Map(campaigns.map((c) => [c.id, c]));
    const campaignIds = campaigns.map((c) => c.id);
    const campaignType = filters.campaignType || campaigns[0].campaign_type;

    // 2. All structures for the in-scope campaigns (region + tactic source).
    const { data: structures, error: structErr } = await supabase
      .from("campaign_structures")
      .select("id, campaign_id, region_name, tactic_id, tactics(name)")
      .in("campaign_id", campaignIds)
      .returns<StructureRow[]>();
    if (structErr) return { ok: false, error: structErr.message };

    const structureById = new Map((structures ?? []).map((s) => [s.id, s]));
    const structureIds = (structures ?? []).map((s) => s.id);

    if (structureIds.length === 0) {
      return {
        ok: false,
        error: "This campaign has no generated structures yet.",
      };
    }

    // 3. All tracker items for those structures (item→structure + coverage).
    const { data: items, error: itemErr } = await supabase
      .from("campaign_tracker_items")
      .select(
        "id, campaign_id, campaign_structure_id, status, go_live_date, nameplates(name), languages(code)"
      )
      .in("campaign_structure_id", structureIds)
      .returns<ItemRow[]>();
    if (itemErr) return { ok: false, error: itemErr.message };

    const liveItems = (items ?? []).filter(
      (it) => it.status === status && it.go_live_date
    );

    if (liveItems.length === 0) {
      return {
        ok: false,
        error:
          "No ads are currently live for the selected filters. Move items to Live in the Work Tracker, then generate again.",
      };
    }

    // Coverage per (tactic, leaf region): total items + how many reached status.
    const coverageMap = new Map<string, Coverage>();
    for (const it of items ?? []) {
      const st = structureById.get(it.campaign_structure_id);
      if (!st) continue;
      const key = `${st.tactic_id}\u0000${st.region_name}`;
      let cov = coverageMap.get(key);
      if (!cov) {
        cov = { tacticId: st.tactic_id, regionLeaf: st.region_name, total: 0, reached: 0 };
        coverageMap.set(key, cov);
      }
      cov.total += 1;
      if (it.status === status) cov.reached += 1;
    }

    // 4. Filter live items by go_live_date range.
    let scopedLive = liveItems;
    if (filters.startDate) {
      scopedLive = scopedLive.filter((it) => it.go_live_date! >= filters.startDate!);
    }
    if (filters.endDate) {
      scopedLive = scopedLive.filter((it) => it.go_live_date! <= filters.endDate!);
    }

    if (scopedLive.length === 0) {
      return {
        ok: false,
        error:
          "No currently live ads match the selected date range. Try widening the range or updating statuses in the Work Tracker.",
      };
    }

    // 5. Region parent + ordering from the campaign-type template.
    const { regionParents, regionOrder } = await resolveRegions(supabase, campaignType);

    // Configured languages per (campaign, tactic, region, nameplate) — display only.
    const configuredLangsByKey = new Map<string, Set<string>>();
    for (const it of items ?? []) {
      const st = structureById.get(it.campaign_structure_id);
      const npName = it.nameplates?.name;
      const code = it.languages?.code;
      if (!st || !npName || !code) continue;
      const key = nameplateLangConfigKey(
        it.campaign_id,
        st.tactic_id,
        st.region_name,
        npName
      );
      if (!configuredLangsByKey.has(key)) configuredLangsByKey.set(key, new Set());
      configuredLangsByKey.get(key)!.add(code);
    }

    // 6. Assemble TimelineEvent[] from stored go_live_date values.
    const events: TimelineEvent[] = [];
    for (const it of scopedLive) {
      const st = structureById.get(it.campaign_structure_id);
      if (!st) continue;
      const campaign = campaignById.get(it.campaign_id);
      if (!campaign) continue;

      events.push({
        trackerItemId: it.id,
        campaignId: it.campaign_id,
        campaignName: campaign.name,
        campaignType: campaign.campaign_type,
        regionLeaf: st.region_name,
        regionParent: regionParents[st.region_name] ?? null,
        tacticId: st.tactic_id,
        tacticName: st.tactics?.name ?? st.tactic_id,
        nameplateName: it.nameplates?.name ?? "—",
        languageCode: it.languages?.code ?? "—",
        newStatus: status,
        changedAt: goLiveDateToIso(it.go_live_date!),
      });
    }

    // 7. Campaign label for the title (include year after month when missing).
    const eventDayKeys = scopedLive.map((it) => it.go_live_date!);
    const onlyCampaign = filters.campaignId
      ? campaignById.get(filters.campaignId)
      : campaigns.length === 1
      ? campaigns[0]
      : null;
    const campaignLabel = onlyCampaign
      ? formatCampaignLabelWithYear(
          onlyCampaign.name,
          resolveCampaignYear(onlyCampaign, eventDayKeys),
        )
      : `${campaignType} (All Campaigns)`;

    const report = buildTimelineReport(events, Array.from(coverageMap.values()), {
      campaignLabel,
      regionOrder,
      configuredLangsByKey,
    });

    return { ok: true, report, eventCount: events.length };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to generate the timeline.";
    return { ok: false, error: message };
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function resolveRegions(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaignType: string
): Promise<{ regionParents: Record<string, string | null>; regionOrder: Record<string, number> }> {
  const { data: typeRow } = await supabase
    .from("campaign_types")
    .select("id")
    .eq("name", campaignType)
    .maybeSingle();

  if (!typeRow) {
    return { regionParents: {}, regionOrder: {} };
  }

  const { data: regions } = await supabase
    .from("campaign_type_regions")
    .select("region_name, parent_region_name, sort_order")
    .eq("campaign_type_id", typeRow.id)
    .order("sort_order", { ascending: true });

  const regionParents: Record<string, string | null> = {};
  const regionOrder: Record<string, number> = {};
  for (const r of regions ?? []) {
    regionParents[r.region_name] = r.parent_region_name;
    regionOrder[r.region_name] = r.sort_order;
  }
  return { regionParents, regionOrder };
}
