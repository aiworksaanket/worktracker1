/**
 * Pending Creative Requirements — UI grouping for the Individual Campaign
 * Dashboard. Row inclusion uses isPendingCreativeWork() from dashboard-stats.ts.
 */

import { OVERALL } from "@/lib/dashboard-stats";

/** One pending (nameplate × language) row for the creative requirements view. */
export type PendingCreativeDetail = {
  type: string;
  regionParent: string;
  subRegion: string;
  tactic: string;
  nameplate: string;
  languageCode: string;
};

/** Template region metadata for ordering sub-regions within a campaign type. */
export type TypeRegionMeta = {
  type: string;
  regionName: string;
  parentRegion: string | null;
  sortOrder: number;
};

export type PendingCreativeNameplate = {
  name: string;
  languages: string[];
};

export type PendingCreativeSubRegion = {
  name: string;
  nameplates: PendingCreativeNameplate[];
};

export type PendingCreativeRegion = {
  name: string;
  displayName: string;
  pendingCount: number;
  subRegions: PendingCreativeSubRegion[];
};

/** Region label shown in the pending creatives UI (code only, no hardcoded expansions). */
export function regionDisplayLabel(code: string): string {
  return code;
}

const TACTIC_TAB_ORDER = ["Display", "Demand Gen", "Social", "YouTube", "3P Tags"];

/** Count pending rows for one tactic within a campaign type scope. */
export function pendingCountForTactic(
  details: PendingCreativeDetail[],
  scope: string,
  tactic: string
): number {
  if (scope === OVERALL) return 0;
  return details.filter((d) => d.type === scope && d.tactic === tactic).length;
}

export function subRegionPendingCount(sub: PendingCreativeSubRegion): number {
  return sub.nameplates.reduce((sum, np) => sum + np.languages.length, 0);
}

/** Tactics that have pending items for a scope, in preferred display order. */
export function pendingTacticsForScope(
  details: PendingCreativeDetail[],
  scope: string,
  fallbackOrder: string[] = TACTIC_TAB_ORDER
): string[] {
  if (scope === OVERALL) return [];
  const set = new Set<string>();
  for (const d of details) {
    if (d.type === scope) set.add(d.tactic);
  }
  const rank = new Map(fallbackOrder.map((t, i) => [t, i]));
  return [...set].sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b) ? rank.get(b)! : Number.MAX_SAFE_INTEGER;
    return ra !== rb ? ra - rb : a.localeCompare(b);
  });
}

function subRegionOrder(
  type: string,
  parent: string,
  regionMeta: TypeRegionMeta[]
): Map<string, number> {
  const order = new Map<string, number>();
  for (const r of regionMeta) {
    if (r.type !== type) continue;
    const bucket = r.parentRegion ?? r.regionName;
    if (bucket !== parent) continue;
    order.set(r.regionName, r.sortOrder);
  }
  return order;
}

function parentRegionsForType(
  type: string,
  regionMeta: TypeRegionMeta[],
  regionOrder: string[]
): string[] {
  const fromMeta = new Set<string>();
  for (const r of regionMeta) {
    if (r.type !== type) continue;
    fromMeta.add(r.parentRegion ?? r.regionName);
  }
  if (fromMeta.size === 0) return [];
  const rank = new Map(regionOrder.map((n, i) => [n, i]));
  return [...fromMeta].sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b) ? rank.get(b)! : Number.MAX_SAFE_INTEGER;
    return ra !== rb ? ra - rb : a.localeCompare(b);
  });
}

/**
 * Build Region → Sub Region → Nameplate → Languages hierarchy for one tactic.
 * Includes all parent regions for the campaign type (even when count is 0).
 */
export function buildPendingCreativeHierarchy(
  details: PendingCreativeDetail[],
  scope: string,
  tactic: string,
  regionMeta: TypeRegionMeta[],
  regionOrder: string[]
): PendingCreativeRegion[] {
  if (scope === OVERALL) return [];

  const scoped = details.filter((d) => d.type === scope && d.tactic === tactic);

  // regionParent → subRegion → nameplate → Set<language>
  const tree = new Map<string, Map<string, Map<string, Set<string>>>>();
  for (const d of scoped) {
    if (!tree.has(d.regionParent)) tree.set(d.regionParent, new Map());
    const subs = tree.get(d.regionParent)!;
    if (!subs.has(d.subRegion)) subs.set(d.subRegion, new Map());
    const nps = subs.get(d.subRegion)!;
    if (!nps.has(d.nameplate)) nps.set(d.nameplate, new Set());
    nps.get(d.nameplate)!.add(d.languageCode);
  }

  const parents = parentRegionsForType(scope, regionMeta, regionOrder);

  return parents.map((parent) => {
    const subs = tree.get(parent) ?? new Map();
    const subOrder = subRegionOrder(scope, parent, regionMeta);

    const subRegionNames = [...subs.keys()].sort((a, b) => {
      const oa = subOrder.get(a) ?? Number.MAX_SAFE_INTEGER;
      const ob = subOrder.get(b) ?? Number.MAX_SAFE_INTEGER;
      return oa !== ob ? oa - ob : a.localeCompare(b);
    });

    let pendingCount = 0;
    const subRegions: PendingCreativeSubRegion[] = subRegionNames.map((subName) => {
      const nps = subs.get(subName)!;
      const nameplates: PendingCreativeNameplate[] = [...nps.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([name, langs]) => {
          const languages = [...langs].sort((a, b) => a.localeCompare(b));
          pendingCount += languages.length;
          return { name, languages };
        });
      return { name: subName, nameplates };
    });

    return {
      name: parent,
      displayName: regionDisplayLabel(parent),
      pendingCount,
      subRegions,
    };
  });
}

/** Plain-text block for one region (Copy Region). */
export function formatRegionCopyText(region: PendingCreativeRegion): string {
  if (region.pendingCount === 0) {
    return "All creatives received for this region.";
  }

  const subNames = region.subRegions.map((s) => s.name);
  const header =
    subNames.length > 0
      ? `${region.name} (${subNames.join(" & ")})`
      : region.name;

  const blocks: string[] = [header, ""];

  for (const sub of region.subRegions) {
    for (const np of sub.nameplates) {
      blocks.push(np.name);
      for (const lang of np.languages) {
        blocks.push(lang);
      }
      blocks.push("");
    }
  }

  while (blocks.length > 0 && blocks[blocks.length - 1] === "") {
    blocks.pop();
  }

  return blocks.join("\n");
}

/** Export all regions for the active tactic as plain text. */
export function formatAllRegionsCopyText(regions: PendingCreativeRegion[]): string {
  return regions
    .map((r) => formatRegionCopyText(r))
    .join("\n\n---\n\n");
}
