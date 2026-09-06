"use server";

import { unstable_noStore as noStore } from "next/cache";

import { failFromDb, toCaughtActionFailure } from "@/lib/errors/action-result";
import { goLiveDateToIso } from "@/lib/go-live-date";
import { createClient } from "@/lib/supabase/server";
import { buildEvergreenReport } from "@/lib/timeline/evergreen-generator";
import { resolveEvergreenRegionLabels } from "@/lib/timeline/evergreen-regions";
import {
  isFestiveReportingActive,
  itemMatchesFestiveScope,
  loadCampaignReportingStream,
} from "@/lib/campaign-reporting-streams";
import {
  buildFestiveTacticSummaryReport,
  buildTacticSummaryReport,
  buildTraffickingStatusBlock,
} from "@/lib/timeline/tactic-summary-generator";
import {
  buildTimelineReport,
  festiveTacticTitleSuffix,
  formatCampaignLabelWithYear,
  headingScopeKey,
  interleaveRegularAndFestiveTactics,
  languageSortRank,
  nameplateLangConfigKey,
  resolveCampaignYear,
  stripAudience,
  structureNameplateOrderKey,
  structureSiblingsKey,
  sortTimelineSubregionsPresent,
  timelineSubregionSortRank,
  type Coverage,
  type HeadingLiveStatus,
  type TacticReport,
  type TimelineEvent,
  type TimelineReport,
  type TraffickingStatusBlock,
} from "@/lib/timeline";
import { isEvergreenTitle } from "@/lib/timeline/render-sections";
import {
  applyPersistedSummaryLines,
  parsePersistedSummaryLines,
  toStoredSummaryLines,
  type CampaignTacticSummarySnapshot,
  type TacticSummaryPersistedLine,
} from "@/lib/timeline/tactic-summary-persist";
import {
  applySavedTacticOrder,
  manualTacticsToReports,
  parsePersistedManualTactics,
  parsePersistedTacticOrder,
  type PersistedManualTactic,
  type TacticOrderKey,
} from "@/lib/timeline/timeline-edit-persist";
import { isTacticSummaryTitle } from "@/lib/timeline/tactic-summary-template";
import { tacticSummaryLineErrorMessages } from "@/lib/timeline-validation";
import {
  requireCampaignTypeName,
  requireManualTimelineTactics,
  requireTacticOrderKeys,
  requireTacticSummaryLines,
} from "@/lib/validation/domain";
import {
  optionalDateKey,
  requireDateRange,
  requireUuid,
} from "@/lib/validation/primitives";

/**
 * Campaign Timeline server actions.
 *
 * The Timeline is generated *dynamically* on every Generate click from fresh
 * `campaign_tracker_items` status plus each item's stored `go_live_date`.
 * Items that were moved back to pending are excluded even if they were live
 * in the past. Generate does not mutate Tracker / Structure / History.
 * Update Changes may persist Regular / Festive Tactic Summary lines only.
 *
 * Region / Tactic are resolved by joining campaign_tracker_items
 * → campaign_structures (region_name, tactic_id). Region parent / ordering
 * come from the campaign-type template (campaign_type_regions).
 *
 * "Fully live by X" vs "X onwards" uses all tracker items under each region
 * heading scope (total items, live count, and distinct go-live dates).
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
  variant: string | null;
  tactics: { name: string } | null;
};
type ItemRow = {
  id: string;
  campaign_id: string;
  campaign_structure_id: string;
  status: string;
  go_live_date: string | null;
  nameplate_id: string;
  language_id: string;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
};

/** Deterministic tracker-item order for timeline generation. */
function sortTrackerItemsForTimeline(
  items: ItemRow[],
  structureById: Map<string, StructureRow>,
  _regionOrder: Record<string, number>,
  nameplateOrderByKey: Map<string, number>
): ItemRow[] {
  return [...items].sort((a, b) => {
    const sa = structureById.get(a.campaign_structure_id);
    const sb = structureById.get(b.campaign_structure_id);
    if (!sa || !sb) return a.id.localeCompare(b.id);

    if (a.campaign_id !== b.campaign_id) {
      return a.campaign_id.localeCompare(b.campaign_id);
    }
    if (sa.tactic_id !== sb.tactic_id) {
      return sa.tactic_id.localeCompare(sb.tactic_id);
    }

    const regionRankA = timelineSubregionSortRank(sa.region_name);
    const regionRankB = timelineSubregionSortRank(sb.region_name);
    if (regionRankA !== regionRankB) return regionRankA - regionRankB;
    if (sa.region_name !== sb.region_name) {
      return a.id.localeCompare(b.id);
    }
    if (a.campaign_structure_id !== b.campaign_structure_id) {
      return a.campaign_structure_id.localeCompare(b.campaign_structure_id);
    }

    const npA = stripAudience(a.nameplates?.name ?? "");
    const npB = stripAudience(b.nameplates?.name ?? "");
    const npRankA =
      nameplateOrderByKey.get(
        structureNameplateOrderKey(a.campaign_structure_id, npA)
      ) ?? Number.MAX_SAFE_INTEGER;
    const npRankB =
      nameplateOrderByKey.get(
        structureNameplateOrderKey(b.campaign_structure_id, npB)
      ) ?? Number.MAX_SAFE_INTEGER;
    if (npRankA !== npRankB) return npRankA - npRankB;
    if (npA !== npB) return npA.localeCompare(npB);

    const langRank =
      languageSortRank(a.languages?.code ?? "") -
      languageSortRank(b.languages?.code ?? "");
    if (langRank !== 0) return langRank;

    return a.id.localeCompare(b.id);
  });
}

export async function generateTimeline(
  filters: TimelineFilters
): Promise<GenerateTimelineResult> {
  noStore();

  try {
    if (!filters || typeof filters !== "object") {
      return { ok: false, error: "Invalid timeline filters." };
    }

    let campaignId: string | null = null;
    if (filters.campaignId) {
      const id = requireUuid(filters.campaignId, "campaign");
      if (!id.ok) return { ok: false, error: id.error };
      campaignId = id.value;
    }

    let campaignType = "";
    if (filters.campaignType) {
      const type = requireCampaignTypeName(filters.campaignType);
      if (!type.ok) return { ok: false, error: type.error };
      campaignType = type.value;
    }

    if (!campaignId && !campaignType) {
      return {
        ok: false,
        error: "Select a campaign type or a specific campaign.",
      };
    }

    const start = optionalDateKey(filters.startDate, "Start date");
    if (!start.ok) return { ok: false, error: start.error };
    const end = optionalDateKey(filters.endDate, "End date");
    if (!end.ok) return { ok: false, error: end.error };
    const range = requireDateRange(start.value, end.value);
    if (!range.ok) return { ok: false, error: range.error };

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
      .select(
        "id, name, campaign_type, start_date, end_date, include_tactic_summary, include_evergreen"
      );
    if (campaignId) {
      campaignQuery = campaignQuery.eq("id", campaignId);
    } else if (campaignType) {
      campaignQuery = campaignQuery.eq("campaign_type", campaignType);
    }
    const { data: campaigns, error: campErr } = await campaignQuery.returns<
      {
        id: string;
        name: string;
        campaign_type: string;
        start_date: string | null;
        end_date: string | null;
        include_tactic_summary: boolean;
        include_evergreen: boolean;
      }[]
    >();
    if (campErr) return failFromDb(campErr, { action: "generateTimeline" }, "Failed to generate the timeline.");
    if (!campaigns || campaigns.length === 0) {
      return { ok: false, error: "No campaigns match the selected filters." };
    }

    const campaignById = new Map(campaigns.map((c) => [c.id, c]));
    const campaignIds = campaigns.map((c) => c.id);
    campaignType = campaignType || campaigns[0].campaign_type;

    // 2. All structures for the in-scope campaigns (region + tactic source).
    const { data: structures, error: structErr } = await supabase
      .from("campaign_structures")
      .select("id, campaign_id, region_name, tactic_id, variant, tactics(name)")
      .in("campaign_id", campaignIds)
      .order("region_name", { ascending: true })
      .order("tactic_id", { ascending: true })
      .returns<StructureRow[]>();
    if (structErr) return failFromDb(structErr, { action: "generateTimeline" }, "Failed to generate the timeline.");

    const structureById = new Map((structures ?? []).map((s) => [s.id, s]));
    const structureIds = (structures ?? []).map((s) => s.id);

    if (structureIds.length === 0) {
      return {
        ok: false,
        error: "This campaign has no generated structures yet.",
      };
    }

    // Campaign Builder nameplate sequence per structure (created_at order).
    const { data: structureNameplates, error: npOrderErr } = await supabase
      .from("campaign_structure_nameplates")
      .select("campaign_structure_id, nameplate_id, created_at")
      .in("campaign_structure_id", structureIds)
      .order("created_at", { ascending: true });
    if (npOrderErr) return failFromDb(npOrderErr, { action: "generateTimeline" }, "Failed to generate the timeline.");

    const structureNameplateIds = [
      ...new Set((structureNameplates ?? []).map((row) => row.nameplate_id)),
    ];
    const nameplateNameById = new Map<string, string>();
    if (structureNameplateIds.length > 0) {
      const { data: nameplateRows, error: npNameErr } = await supabase
        .from("nameplates")
        .select("id, name")
        .in("id", structureNameplateIds);
      if (npNameErr) return failFromDb(npNameErr, { action: "generateTimeline" }, "Failed to generate the timeline.");
      for (const np of nameplateRows ?? []) {
        nameplateNameById.set(np.id, stripAudience(np.name));
      }
    }

    const nameplateOrderByKey = new Map<string, number>();
    const nameplateCounters = new Map<string, number>();
    for (const row of structureNameplates ?? []) {
      const structureId = row.campaign_structure_id;
      const npName = nameplateNameById.get(row.nameplate_id) ?? "";
      if (!npName) continue;
      const key = structureNameplateOrderKey(structureId, npName);
      if (nameplateOrderByKey.has(key)) continue;
      const next = nameplateCounters.get(structureId) ?? 0;
      nameplateOrderByKey.set(key, next);
      nameplateCounters.set(structureId, next + 1);
    }

    // 3. All tracker items for those structures (item→structure + coverage).
    const { data: rawItems, error: itemErr } = await supabase
      .from("campaign_tracker_items")
      .select(
        "id, campaign_id, campaign_structure_id, status, go_live_date, nameplate_id, language_id, nameplates(name), languages(code)"
      )
      .in("campaign_structure_id", structureIds)
      .order("campaign_structure_id", { ascending: true })
      .order("nameplate_id", { ascending: true })
      .order("language_id", { ascending: true })
      .order("id", { ascending: true })
      .returns<ItemRow[]>();
    if (itemErr) return failFromDb(itemErr, { action: "generateTimeline" }, "Failed to generate the timeline.");

    // 5. Region parent + ordering from each in-scope campaign type template.
    const campaignTypesInScope = [...new Set(campaigns.map((c) => c.campaign_type))];
    const regionParentsByType = new Map<string, Record<string, string | null>>();
    const regionOrder: Record<string, number> = {};
    for (const typeName of campaignTypesInScope) {
      const resolved = await resolveRegions(supabase, typeName);
      regionParentsByType.set(typeName, resolved.regionParents);
      Object.assign(regionOrder, resolved.regionOrder);
    }

    const items = sortTrackerItemsForTimeline(
      rawItems ?? [],
      structureById,
      regionOrder,
      nameplateOrderByKey
    );

    const liveItems = (items ?? []).filter(
      (it) => it.status === status && it.go_live_date
    );

    if (liveItems.length === 0) {
      const campaign = campaignId ? campaignById.get(campaignId) : null;
      if (campaign) {
        const prepended = await buildPrependedSections(supabase, campaign);
        if (prepended.tactics.length > 0 || prepended.traffickingStatus) {
          return {
            ok: true,
            report: {
              generatedAt: new Date().toISOString(),
              traffickingStatus: prepended.traffickingStatus,
              tactics: prepended.tactics,
            },
            eventCount: 0,
          };
        }
      }
      return {
        ok: false,
        error:
          "No ads are currently live for the selected filters. Move items to Live in Tracker, then generate again.",
      };
    }

    const festiveConfig = campaignId
      ? await loadCampaignReportingStream(supabase, campaignId)
      : null;
    const festiveOn = isFestiveReportingActive(festiveConfig);

    const regularItems = festiveOn
      ? items.filter((it) => {
          const st = structureById.get(it.campaign_structure_id);
          return (
            !st ||
            !itemMatchesFestiveScope(it, festiveStructureScope(st), festiveConfig!)
          );
        })
      : items;
    const festiveItems = festiveOn
      ? items.filter((it) => {
          const st = structureById.get(it.campaign_structure_id);
          return Boolean(
            st &&
              itemMatchesFestiveScope(it, festiveStructureScope(st), festiveConfig!)
          );
        })
      : [];

    const regularLive = filterLiveByRange(regularItems, status, range.value);
    const festiveLive = filterLiveByRange(festiveItems, status, range.value);

    if (regularLive.length === 0 && festiveLive.length === 0) {
      return {
        ok: false,
        error:
          "No currently live ads match the selected date range. Try widening the range or updating statuses in Tracker.",
      };
    }

    const eventDayKeys = [...regularLive, ...festiveLive].map(
      (it) => it.go_live_date!
    );
    const onlyCampaign = campaignId
      ? campaignById.get(campaignId)
      : campaigns.length === 1
      ? campaigns[0]
      : null;
    const campaignLabel = onlyCampaign
      ? formatCampaignLabelWithYear(
          onlyCampaign.name,
          resolveCampaignYear(onlyCampaign, eventDayKeys)
        )
      : `${campaignType} (All Campaigns)`;

    const structureLeavesByKey = buildStructureLeavesByKey(
      structures ?? [],
      campaignById,
      regionParentsByType,
      regionOrder
    );

    const shared = {
      structureById,
      campaignById,
      regionParentsByType,
      regionOrder,
      nameplateOrderByKey,
      structureLeavesByKey,
      status,
      campaignLabel,
    };

    const regularBuilt = buildStreamReport(regularItems, regularLive, shared, {
      configuredLangsByKey: buildConfiguredLangsByKey(
        regularItems,
        structureById
      ),
    });

    const festiveBuilt =
      festiveOn && festiveConfig && festiveLive.length > 0
        ? buildStreamReport(festiveItems, festiveLive, shared, {
            titleSuffix: festiveTacticTitleSuffix(festiveConfig.name),
          })
        : { report: { generatedAt: new Date().toISOString(), tactics: [] }, eventCount: 0 };

    let festiveSummary: TacticReport | null = null;
    if (festiveOn && festiveConfig && festiveLive.length > 0 && onlyCampaign) {
      const tacticNameById = new Map<string, string>();
      for (const st of structureById.values()) {
        if (st.tactics?.name) tacticNameById.set(st.tactic_id, st.tactics.name);
      }
      const festiveTacticNames = festiveConfig.tacticIds
        .map((id) => tacticNameById.get(id))
        .filter((n): n is string => Boolean(n));
      festiveSummary = buildFestiveTacticSummaryReport({
        campaignName: onlyCampaign.name,
        campaignType: onlyCampaign.campaign_type,
        startDate: onlyCampaign.start_date,
        endDate: onlyCampaign.end_date,
        streamName: festiveConfig.name,
        tacticNames: festiveTacticNames,
      });
    }

    const interleaved = interleaveRegularAndFestiveTactics(
      regularBuilt.report.tactics,
      festiveBuilt.report.tactics
    );

    let summaryTactics: TacticReport[] = [];
    let evergreenTactics: TacticReport[] = [];
    let traffickingStatus: TraffickingStatusBlock | null | undefined =
      regularBuilt.report.traffickingStatus;

    if (campaignId) {
      const campaign = campaignById.get(campaignId);
      if (campaign) {
        const prepended = await buildPrependedSections(supabase, campaign);
        summaryTactics = prepended.tactics.filter((t) =>
          isTacticSummaryTitle(t.title)
        );
        evergreenTactics = prepended.tactics.filter((t) =>
          isEvergreenTitle(t.title)
        );
        if (prepended.traffickingStatus) {
          traffickingStatus = prepended.traffickingStatus;
        }
      }
    }

    if (campaignId) {
      const savedSummaries = await loadCampaignTacticSummaries(
        supabase,
        campaignId
      );
      if (savedSummaries.regular && summaryTactics[0]) {
        summaryTactics[0] = applyPersistedSummaryLines(
          summaryTactics[0],
          savedSummaries.regular
        );
      }
      if (savedSummaries.festive && festiveSummary) {
        festiveSummary = applyPersistedSummaryLines(
          festiveSummary,
          savedSummaries.festive
        );
      }
    }

    const generatedTactics = [
      ...summaryTactics,
      ...(festiveSummary ? [festiveSummary] : []),
      ...evergreenTactics,
      ...interleaved,
    ];

    const extras = campaignId
      ? await loadCampaignTimelineManualEdits(supabase, campaignId)
      : { manuals: [], order: [] };
    const tactics = applySavedTacticOrder(
      generatedTactics,
      extras.manuals,
      extras.order.length > 0 ? extras.order : null
    );

    return {
      ok: true,
      report: {
        generatedAt: new Date().toISOString(),
        traffickingStatus,
        tactics,
      },
      eventCount: regularBuilt.eventCount + festiveBuilt.eventCount,
    };
  } catch (error) {
    return toCaughtActionFailure(error, { action: "generateTimeline" }, "Failed to generate the timeline.");
  }
}

function festiveStructureScope(st: StructureRow): {
  region_name: string;
  tactic_id: string;
  variant: string | null;
  tacticName: string | null;
} {
  return {
    region_name: st.region_name,
    tactic_id: st.tactic_id,
    variant: st.variant,
    tacticName: st.tactics?.name ?? null,
  };
}

function filterLiveByRange(
  items: ItemRow[],
  status: string,
  range: { startDate: string | null; endDate: string | null }
): ItemRow[] {
  let live = items.filter((it) => it.status === status && it.go_live_date);
  if (range.startDate) {
    live = live.filter((it) => it.go_live_date! >= range.startDate!);
  }
  if (range.endDate) {
    live = live.filter((it) => it.go_live_date! <= range.endDate!);
  }
  return live;
}

function buildCoverageList(
  items: ItemRow[],
  structureById: Map<string, StructureRow>,
  status: string
): Coverage[] {
  const coverageMap = new Map<string, Coverage>();
  for (const it of items) {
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
  return Array.from(coverageMap.values());
}

function buildConfiguredLangsByKey(
  items: ItemRow[],
  structureById: Map<string, StructureRow>
): Map<string, Set<string>> {
  const configuredLangsByKey = new Map<string, Set<string>>();
  for (const it of items) {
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
  return configuredLangsByKey;
}

function eventsFromLive(
  scopedLive: ItemRow[],
  structureById: Map<string, StructureRow>,
  campaignById: Map<string, CampaignInScope>,
  regionParentsByType: Map<string, Record<string, string | null>>,
  status: string
): TimelineEvent[] {
  const events: TimelineEvent[] = [];
  for (const it of scopedLive) {
    const st = structureById.get(it.campaign_structure_id);
    if (!st) continue;
    const campaign = campaignById.get(it.campaign_id);
    if (!campaign) continue;
    const regionParents = regionParentsByType.get(campaign.campaign_type) ?? {};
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
      campaignStructureId: it.campaign_structure_id,
    });
  }
  return events;
}

function buildStreamReport(
  streamItems: ItemRow[],
  scopedLive: ItemRow[],
  shared: {
    structureById: Map<string, StructureRow>;
    campaignById: Map<string, CampaignInScope>;
    regionParentsByType: Map<string, Record<string, string | null>>;
    regionOrder: Record<string, number>;
    nameplateOrderByKey: Map<string, number>;
    structureLeavesByKey: Map<string, string[]>;
    status: string;
    campaignLabel: string;
  },
  options: {
    configuredLangsByKey?: Map<string, Set<string>>;
    titleSuffix?: string;
  }
): { report: TimelineReport; eventCount: number } {
  const events = eventsFromLive(
    scopedLive,
    shared.structureById,
    shared.campaignById,
    shared.regionParentsByType,
    shared.status
  );
  if (events.length === 0) {
    return {
      report: { generatedAt: new Date().toISOString(), tactics: [] },
      eventCount: 0,
    };
  }
  const headingLiveStatusByKey = buildHeadingLiveStatusByKey(
    streamItems,
    shared.structureById,
    shared.campaignById,
    shared.regionParentsByType,
    shared.status
  );
  const report = buildTimelineReport(
    events,
    buildCoverageList(streamItems, shared.structureById, shared.status),
    {
      campaignLabel: shared.campaignLabel,
      regionOrder: shared.regionOrder,
      configuredLangsByKey: options.configuredLangsByKey,
      nameplateOrderByKey: shared.nameplateOrderByKey,
      structureLeavesByKey: shared.structureLeavesByKey,
      headingLiveStatusByKey,
      titleSuffix: options.titleSuffix,
    }
  );
  return { report, eventCount: events.length };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

type CampaignInScope = {
  id: string;
  name: string;
  campaign_type: string;
  start_date: string | null;
  end_date: string | null;
  include_tactic_summary: boolean;
  include_evergreen: boolean;
};

type PrependedSections = {
  tactics: TacticReport[];
  traffickingStatus: TraffickingStatusBlock | null;
};

async function buildPrependedSections(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaign: Pick<
    CampaignInScope,
    | "name"
    | "campaign_type"
    | "start_date"
    | "end_date"
    | "include_tactic_summary"
    | "include_evergreen"
  >
): Promise<PrependedSections> {
  const tactics: TacticReport[] = [];
  let traffickingStatus: TraffickingStatusBlock | null = null;
  const summaryInput = {
    campaignName: campaign.name,
    campaignType: campaign.campaign_type,
    startDate: campaign.start_date,
    endDate: campaign.end_date,
  };

  if (campaign.include_tactic_summary) {
    const summary = buildTacticSummaryReport(summaryInput);
    if (summary) {
      tactics.push(summary);
      traffickingStatus = buildTraffickingStatusBlock(summaryInput);
    }
  }

  if (campaign.include_evergreen) {
    tactics.push(await buildEvergreenTacticForCampaign(supabase, campaign));
  }

  return { tactics, traffickingStatus };
}

async function buildEvergreenTacticForCampaign(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaign: Pick<
    CampaignInScope,
    "name" | "campaign_type" | "start_date" | "end_date"
  >
) {
  const regionLabels = await resolveEvergreenRegionLabels(
    supabase,
    campaign.campaign_type
  );
  return buildEvergreenReport({
    campaignName: campaign.name,
    campaignType: campaign.campaign_type,
    startDate: campaign.start_date,
    endDate: campaign.end_date,
    regionLabels,
  });
}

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

/** Leaf regions in generated structure grouped by parent (campaign_structures + template). */
function buildStructureLeavesByKey(
  structures: StructureRow[],
  campaignById: Map<string, { campaign_type: string }>,
  regionParentsByType: Map<string, Record<string, string | null>>,
  _regionOrder: Record<string, number>
): Map<string, string[]> {
  const leavesByKey = new Map<string, Set<string>>();

  for (const st of structures) {
    const campaign = campaignById.get(st.campaign_id);
    if (!campaign) continue;
    const parents = regionParentsByType.get(campaign.campaign_type) ?? {};
    const parent = parents[st.region_name];
    if (!parent) continue;

    const key = structureSiblingsKey(st.campaign_id, st.tactic_id, parent);
    if (!leavesByKey.has(key)) leavesByKey.set(key, new Set());
    leavesByKey.get(key)!.add(st.region_name);
  }

  const result = new Map<string, string[]>();
  for (const [key, leaves] of leavesByKey) {
    result.set(key, sortTimelineSubregionsPresent([...leaves]));
  }
  return result;
}

/** Tracker live counts and go-live dates per region heading scope. */
function buildHeadingLiveStatusByKey(
  items: ItemRow[],
  structureById: Map<string, StructureRow>,
  campaignById: Map<string, { campaign_type: string }>,
  regionParentsByType: Map<string, Record<string, string | null>>,
  status: string
): Map<string, HeadingLiveStatus> {
  const accum = new Map<
    string,
    { total: number; live: number; liveDates: Set<string> }
  >();

  for (const it of items) {
    const st = structureById.get(it.campaign_structure_id);
    if (!st) continue;
    const campaign = campaignById.get(it.campaign_id);
    if (!campaign) continue;

    const parent =
      (regionParentsByType.get(campaign.campaign_type) ?? {})[st.region_name] ?? null;
    const scopeKey = headingScopeKey(
      it.campaign_id,
      st.tactic_id,
      parent,
      st.region_name
    );

    let entry = accum.get(scopeKey);
    if (!entry) {
      entry = { total: 0, live: 0, liveDates: new Set() };
      accum.set(scopeKey, entry);
    }

    entry.total += 1;
    if (it.status === status && it.go_live_date) {
      entry.live += 1;
      entry.liveDates.add(it.go_live_date);
    }
  }

  const result = new Map<string, HeadingLiveStatus>();
  for (const [key, entry] of accum) {
    result.set(key, {
      total: entry.total,
      live: entry.live,
      liveDates: [...entry.liveDates].sort(),
    });
  }
  return result;
}

async function loadCampaignTacticSummaries(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaignId: string
): Promise<CampaignTacticSummarySnapshot> {
  const { data } = await supabase
    .from("campaign_timeline_tactic_summaries")
    .select("kind, lines")
    .eq("campaign_id", campaignId)
    .returns<{ kind: "regular" | "festive"; lines: unknown }[]>();

  const snapshot: CampaignTacticSummarySnapshot = {
    regular: null,
    festive: null,
  };
  for (const row of data ?? []) {
    const lines = parsePersistedSummaryLines(row.lines);
    if (!lines) continue;
    if (row.kind === "regular") snapshot.regular = lines;
    if (row.kind === "festive") snapshot.festive = lines;
  }
  return snapshot;
}

async function loadCampaignTimelineManualEdits(
  supabase: Awaited<ReturnType<typeof createClient>>,
  campaignId: string
): Promise<{ manuals: TacticReport[]; order: TacticOrderKey[] }> {
  const { data } = await supabase
    .from("campaign_timeline_manual_edits")
    .select("manual_tactics, tactic_order")
    .eq("campaign_id", campaignId)
    .maybeSingle()
    .returns<{ manual_tactics: unknown; tactic_order: unknown }>();

  if (!data) return { manuals: [], order: [] };
  return {
    manuals: manualTacticsToReports(parsePersistedManualTactics(data.manual_tactics)),
    order: parsePersistedTacticOrder(data.tactic_order),
  };
}

export type SaveTimelineTacticSummariesInput = {
  campaignId: string;
  regular?: TacticSummaryPersistedLine[] | null;
  festive?: TacticSummaryPersistedLine[] | null;
  manualTactics?: PersistedManualTactic[];
  tacticOrder?: TacticOrderKey[];
};

export async function saveTimelineTacticSummaries(
  input: SaveTimelineTacticSummariesInput
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const campaignId = requireUuid(input.campaignId, "campaign");
    if (!campaignId.ok) return { ok: false, error: campaignId.error };

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Not authenticated." };

    const kinds: {
      kind: "regular" | "festive";
      lines: TacticSummaryPersistedLine[] | null | undefined;
    }[] = [
      { kind: "regular", lines: input.regular },
      { kind: "festive", lines: input.festive },
    ];

    for (const entry of kinds) {
      if (entry.lines === undefined || entry.lines === null) continue;
      const parsed = requireTacticSummaryLines(entry.lines);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      const generatedAt = new Date().toISOString();
      for (const line of parsed.value) {
        const lineErrors = tacticSummaryLineErrorMessages(
          line.heading,
          line.dateLabel,
          generatedAt
        );
        if (lineErrors.length > 0) {
          return {
            ok: false,
            error: `${line.heading}: ${lineErrors[0]}`,
          };
        }
      }

      const { error } = await supabase
        .from("campaign_timeline_tactic_summaries")
        .upsert(
          {
            campaign_id: campaignId.value,
            kind: entry.kind,
            lines: toStoredSummaryLines(parsed.value),
          },
          { onConflict: "campaign_id,kind" }
        );
      if (error) {
        return failFromDb(
          error,
          { action: "saveTimelineTacticSummaries" },
          "Failed to save Tactic Summary."
        );
      }
    }

    if (input.manualTactics !== undefined || input.tacticOrder !== undefined) {
      const manuals = requireManualTimelineTactics(input.manualTactics ?? []);
      if (!manuals.ok) return { ok: false, error: manuals.error };
      const order = requireTacticOrderKeys(input.tacticOrder ?? []);
      if (!order.ok) return { ok: false, error: order.error };

      const { error: extrasError } = await supabase
        .from("campaign_timeline_manual_edits")
        .upsert(
          {
            campaign_id: campaignId.value,
            manual_tactics: manuals.value,
            tactic_order: order.value,
          },
          { onConflict: "campaign_id" }
        );
      if (extrasError) {
        return failFromDb(
          extrasError,
          { action: "saveTimelineTacticSummaries" },
          "Failed to save Timeline tactics."
        );
      }
    }

    return { ok: true };
  } catch (error) {
    return toCaughtActionFailure(
      error,
      { action: "saveTimelineTacticSummaries" },
      "Failed to save Tactic Summary."
    );
  }
}
