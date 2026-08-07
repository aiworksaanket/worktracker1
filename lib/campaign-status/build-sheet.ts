import { buildCampaignStatusCell, buildBlockTitle, tacticTabLabel } from "@/lib/campaign-status/format";
import type {
  CampaignStatusBlock,
  CampaignStatusCell,
  CampaignStatusSheet,
  CampaignStatusTab,
} from "@/lib/campaign-status/types";
import {
  TIMELINE_PARENT_REGION_ORDER,
  TIMELINE_SUBREGION_ORDER,
  languageSortRank,
  stripAudience,
  timelineRegionRule,
} from "@/lib/timeline";
import { DEFAULT_VARIANT } from "@/lib/variants";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import type { CampaignStatus } from "@/types/database";

/** Sheet language order matches the Google Sheet (FIL first), then leftovers. */
const STATUS_LANGUAGE_ORDER = [
  "FIL",
  "HIN",
  "PUN",
  "CHT",
  "CHS",
  "SPN",
  "ARB",
  "FRS",
  "FRE",
] as const;

const TACTIC_TAB_ORDER = [
  "Display",
  "Demand Gen",
  "Social",
  "YouTube",
  "3P Tags",
];

/**
 * Campaign Status region grouping — matches the client Google Sheet.
 * Note: PAC is separate here (VTDA / BCITDA blocks), unlike Timeline headings.
 */
export function statusSheetRegionRule(
  parent: string | null
): "combined" | "separate" | "standalone" {
  if (!parent) return "standalone";
  if (parent === "PRA") return "combined";
  if (parent === "PAC" || parent === "CEN") return "separate";
  return timelineRegionRule(parent);
}

export type StatusSheetItemInput = {
  id: string;
  campaign_structure_id: string;
  status: "pending" | "approval_pending" | "live";
  go_live_date: string | null;
  nameplateName: string;
  languageCode: string;
};

export type StatusSheetStructureInput = {
  id: string;
  region_name: string;
  tactic_id: string;
  tacticName: string;
  variant: string;
};

export type BuildCampaignStatusSheetInput = {
  campaignId: string;
  campaignName: string;
  campaignType: string;
  campaignStatus: CampaignStatus;
  structures: StatusSheetStructureInput[];
  items: StatusSheetItemInput[];
  regionParents: Record<string, string | null>;
  /** structureId → ordered nameplate display names from Builder. */
  nameplateOrderByStructure: Map<string, string[]>;
};

function languageRank(code: string): number {
  const i = STATUS_LANGUAGE_ORDER.indexOf(
    code as (typeof STATUS_LANGUAGE_ORDER)[number]
  );
  if (i !== -1) return i;
  return STATUS_LANGUAGE_ORDER.length + languageSortRank(code);
}

function sortLanguages(codes: string[]): string[] {
  return [...codes].sort((a, b) => {
    const r = languageRank(a) - languageRank(b);
    return r !== 0 ? r : a.localeCompare(b);
  });
}

function parentRank(parent: string | null, leaf: string): number {
  const key = parent ?? (leaf === "ATL" ? "ATL" : leaf);
  const i = TIMELINE_PARENT_REGION_ORDER.indexOf(
    key as (typeof TIMELINE_PARENT_REGION_ORDER)[number]
  );
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

function leafRank(leaf: string): number {
  const i = TIMELINE_SUBREGION_ORDER.indexOf(
    leaf as (typeof TIMELINE_SUBREGION_ORDER)[number]
  );
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

function tacticRank(name: string): number {
  const i = TACTIC_TAB_ORDER.indexOf(name);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

type BlockBucket = {
  key: string;
  regionParent: string | null;
  regionLeaves: string[];
  combined: boolean;
  tacticId: string;
  tacticName: string;
  variant: string;
  structureIds: string[];
};

function mergeCells(
  a: CampaignStatusCell | undefined,
  b: CampaignStatusCell
): CampaignStatusCell {
  if (!a) return b;
  const itemIds = [...new Set([...a.itemIds, ...b.itemIds])];
  const candidates = [a, b].filter(
    (c) => c.status === "live" && c.goLiveDate
  );
  if (candidates.length === 0) {
    return buildCampaignStatusCell(itemIds, "pending", null);
  }
  candidates.sort((x, y) =>
    (x.goLiveDate ?? "").localeCompare(y.goLiveDate ?? "")
  );
  const best = candidates[0]!;
  return buildCampaignStatusCell(itemIds, "live", best.goLiveDate);
}

/**
 * Pivot tracker items into tactic tabs → region blocks → Language × Nameplate grids.
 */
export function buildCampaignStatusSheet(
  input: BuildCampaignStatusSheetInput
): CampaignStatusSheet {
  const itemsByStructure = new Map<string, StatusSheetItemInput[]>();
  for (const item of input.items) {
    if (!itemsByStructure.has(item.campaign_structure_id)) {
      itemsByStructure.set(item.campaign_structure_id, []);
    }
    itemsByStructure.get(item.campaign_structure_id)!.push(item);
  }

  // Group structures into sheet blocks.
  const buckets = new Map<string, BlockBucket>();

  for (const st of input.structures) {
    const parent = input.regionParents[st.region_name] ?? null;
    const rule = statusSheetRegionRule(parent);
    const variant = st.variant || DEFAULT_VARIANT;
    const combined = rule === "combined" && Boolean(parent);
    const key = combined
      ? `${st.tactic_id}\0${variant}\0${parent}\0combined`
      : `${st.tactic_id}\0${variant}\0${st.region_name}\0leaf`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        key,
        regionParent: parent,
        regionLeaves: [],
        combined,
        tacticId: st.tactic_id,
        tacticName: st.tacticName,
        variant,
        structureIds: [],
      };
      buckets.set(key, bucket);
    }
    if (!bucket.regionLeaves.includes(st.region_name)) {
      bucket.regionLeaves.push(st.region_name);
    }
    if (!bucket.structureIds.includes(st.id)) {
      bucket.structureIds.push(st.id);
    }
  }

  for (const bucket of buckets.values()) {
    bucket.regionLeaves.sort(
      (a, b) => leafRank(a) - leafRank(b) || a.localeCompare(b)
    );
  }

  const blocks: CampaignStatusBlock[] = [];

  for (const bucket of buckets.values()) {
    const title = buildBlockTitle({
      regionParent: bucket.regionParent,
      regionLeaf: bucket.regionLeaves[0] ?? "—",
      combined: bucket.combined,
      tacticName: bucket.tacticName,
      variant: bucket.variant,
    });

    // Nameplate column order: first-seen Builder order across structures, then alpha.
    const npOrder: string[] = [];
    const npSeen = new Set<string>();
    for (const sid of bucket.structureIds) {
      for (const name of input.nameplateOrderByStructure.get(sid) ?? []) {
        const clean = stripAudience(name);
        if (!clean || npSeen.has(clean)) continue;
        npSeen.add(clean);
        npOrder.push(clean);
      }
    }

    const cells: Record<string, Record<string, CampaignStatusCell>> = {};
    const langSet = new Set<string>();

    for (const sid of bucket.structureIds) {
      for (const item of itemsByStructure.get(sid) ?? []) {
        const np = stripAudience(item.nameplateName);
        const lang = item.languageCode;
        if (!np || !lang) continue;
        langSet.add(lang);
        if (!npSeen.has(np)) {
          npSeen.add(np);
          npOrder.push(np);
        }
        const next = buildCampaignStatusCell(
          [item.id],
          item.status,
          item.go_live_date
        );
        if (!cells[lang]) cells[lang] = {};
        cells[lang][np] = mergeCells(cells[lang][np], next);
      }
    }

    // Ensure every nameplate column exists for every language row (Pending).
    const languageRows = sortLanguages([...langSet]);
    for (const lang of languageRows) {
      if (!cells[lang]) cells[lang] = {};
      for (const np of npOrder) {
        if (!cells[lang][np]) {
          cells[lang][np] = buildCampaignStatusCell([], "pending", null);
        }
      }
    }

    blocks.push({
      id: bucket.key,
      title,
      regionParent: bucket.regionParent,
      regionLeaves: bucket.regionLeaves,
      tacticId: bucket.tacticId,
      tacticName: bucket.tacticName,
      variant: bucket.variant,
      nameplateColumns: npOrder,
      languageRows,
      cells,
    });
  }

  blocks.sort((a, b) => {
    const tr = tacticRank(a.tacticName) - tacticRank(b.tacticName);
    if (tr !== 0) return tr;
    const vr = a.variant.localeCompare(b.variant);
    if (vr !== 0) return vr;
    const pr =
      parentRank(a.regionParent, a.regionLeaves[0] ?? "") -
      parentRank(b.regionParent, b.regionLeaves[0] ?? "");
    if (pr !== 0) return pr;
    const lr =
      leafRank(a.regionLeaves[0] ?? "") - leafRank(b.regionLeaves[0] ?? "");
    if (lr !== 0) return lr;
    return a.title.localeCompare(b.title);
  });

  const tabsMap = new Map<string, CampaignStatusTab>();
  for (const block of blocks) {
    const tabKey = block.tacticId;
    let tab = tabsMap.get(tabKey);
    if (!tab) {
      tab = {
        tacticId: block.tacticId,
        tacticName: block.tacticName,
        label: tacticTabLabel(block.tacticName),
        blocks: [],
      };
      tabsMap.set(tabKey, tab);
    }
    tab.blocks.push(block);
  }

  const tabs = [...tabsMap.values()].sort(
    (a, b) =>
      tacticRank(a.tacticName) - tacticRank(b.tacticName) ||
      a.tacticName.localeCompare(b.tacticName)
  );

  return {
    campaignId: input.campaignId,
    campaignName: input.campaignName,
    campaignType: input.campaignType,
    readOnly: isCampaignTrackerReadOnly(input.campaignStatus),
    tabs,
  };
}
