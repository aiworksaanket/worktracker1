/**
 * Campaign Timeline — report model + grouping logic.
 *
 * Pure and server-safe (no React, no Supabase). Turns the flat list of
 * status-change events read from `campaign_tracker_history` into a structured,
 * client-ready report that matches the exact format the team already sends:
 *
 *   [TDA] Toyota - {Campaign} - {Tactic} - Regular MC Assets In-market Status:
 *     • PAC (VTDA & BCITDA): Jun 12 (Fri) onwards
 *         ○ TacomaGas & TundraGas (HIN, CHT & CHS) - Jun 12 (Fri)
 *         ○ PriusPlugHyb (FIL) - Jun 12 (Fri)
 *     • ATL: Fully live by Jun 17 (Wed)
 *         ○ ...
 *
 * One titled report is produced per Tactic. Tracker / Structure / History are
 * never written. Tactic Summary lines, manually added tactics, and tactic
 * order can be saved separately for the next Generate.
 */

// ─── Raw input ───────────────────────────────────────────────────────────────

/** One resolved "went to target status" event for a single tracker item. */
export type TimelineEvent = {
  trackerItemId: string;
  campaignId: string;
  campaignName: string;
  campaignType: string;
  /** Leaf region name from the structure (e.g. "VTDA", "ATL"). */
  regionLeaf: string;
  /** Parent group name from the campaign-type template, or null if top-level. */
  regionParent: string | null;
  tacticId: string;
  tacticName: string;
  nameplateName: string;
  languageCode: string;
  newStatus: string;
  /** ISO timestamp of the transition. */
  changedAt: string;
  /** Source structure — used for Builder nameplate ordering only. */
  campaignStructureId: string;
};

/**
 * Per (tactic, leaf-region) coverage: how many tracker items exist in total
 * vs how many have reached the target status.
 */
export type Coverage = {
  tacticId: string;
  regionLeaf: string;
  total: number;
  reached: number;
};

/** How region headings are grouped under a parent label. */
export type TimelineRegionRule = "combined" | "separate" | "standalone";

/**
 * Permanent Timeline heading rules per parent region group.
 * Geography comes from campaign structure — never from row signatures.
 */
export const TIMELINE_REGION_RULES: Record<string, TimelineRegionRule> = {
  PRA: "combined",
  PAC: "combined",
  CEN: "separate",
};

export function timelineRegionRule(parent: string | null): TimelineRegionRule {
  if (!parent) return "standalone";
  return TIMELINE_REGION_RULES[parent] ?? "standalone";
}

/** Fixed parent-region sequence for timeline display (all campaign types). */
export const TIMELINE_PARENT_REGION_ORDER = ["CEN", "PRA", "PAC", "ATL"] as const;

/** Fixed subregion sequence for timeline display (all campaign types). */
export const TIMELINE_SUBREGION_ORDER = [
  "OTDA",
  "SWOTDA",
  "NOTDA",
  "AB",
  "MB",
  "SK",
  "VTDA",
  "BCITDA",
  "ATL",
] as const;

export function timelineSubregionSortRank(name: string): number {
  const i = TIMELINE_SUBREGION_ORDER.indexOf(
    name as (typeof TIMELINE_SUBREGION_ORDER)[number]
  );
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

function timelineParentSortRank(parent: string | null, leaf: string): number {
  const parentKey = parent ?? (leaf === "ATL" ? "ATL" : leaf);
  const i = TIMELINE_PARENT_REGION_ORDER.indexOf(
    parentKey as (typeof TIMELINE_PARENT_REGION_ORDER)[number]
  );
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

/** Composite display rank for one region heading block. */
export function timelineRegionDisplayOrder(
  regionLeaf: string,
  regionParent: string | null
): number {
  return (
    timelineParentSortRank(regionParent, regionLeaf) * 100 +
    timelineSubregionSortRank(regionLeaf)
  );
}

/** Present subregions sorted in fixed business order; skips absent regions. */
export function sortTimelineSubregionsPresent(leaves: string[]): string[] {
  const present = new Set(leaves);
  return TIMELINE_SUBREGION_ORDER.filter((leaf) => present.has(leaf));
}

/** Live-status scope for one region heading (all tracker items under that heading). */
export type HeadingLiveStatus = {
  total: number;
  live: number;
  /** Distinct YYYY-MM-DD go-live dates among live items. */
  liveDates: string[];
};

/** Key for structure sibling lists: campaign + tactic + parent. */
export function structureSiblingsKey(
  campaignId: string,
  tacticId: string,
  parent: string
): string {
  return `${campaignId}\u0000${tacticId}\u0000${parent}`;
}

/** Key for heading-level live status lookups. */
export function headingScopeKey(
  campaignId: string,
  tacticId: string,
  regionParent: string | null,
  regionLeaf: string
): string {
  const rule = timelineRegionRule(regionParent);
  if (rule === "standalone") {
    return `${campaignId}\u0000${tacticId}\u0000\u0000${regionLeaf}`;
  }
  if (rule === "separate") {
    return `${campaignId}\u0000${tacticId}\u0000${regionParent}\u0000${regionLeaf}`;
  }
  return `${campaignId}\u0000${tacticId}\u0000${regionParent}\u0000`;
}

// ─── Editable report model ───────────────────────────────────────────────────

export type ReportRow = {
  id: string;
  kind: "item";
  /** e.g. "TacomaGas & TundraGas". Editable. */
  nameplates: string;
  /** e.g. "HIN, CHT, CHS" or "All Lang". Editable. */
  languages: string;
  /** e.g. "Jun 12 (Fri)". Editable. */
  date: string;
};

export type ReportRegionBlock = {
  id: string;
  /** Left side of the header, e.g. "PAC (VTDA & BCITDA)" or "ATL". Editable. */
  heading: string;
  /** Right side, e.g. "Jun 12 (Fri) onwards" / "Fully live by Jun 17 (Wed)". */
  dateLabel: string;
  rows: ReportRow[];
};

export type TacticReport = {
  id: string;
  /** Full title line. Editable. */
  title: string;
  regions: ReportRegionBlock[];
  /** True when the user added this tactic in Timeline Edit (not from Tracker). */
  manual?: boolean;
  /** Stable id for saved manual tactics / order. */
  persistKey?: string;
};

/** Editable free-form link/text block — not a tactic or region. */
export type TraffickingStatusBlock = {
  id: string;
  /** Display label, e.g. "Trafficking Status". */
  label: string;
  /** Editable body (default campaign text; user may paste sheet links). */
  text: string;
};

export type TimelineReport = {
  generatedAt: string;
  /** Present when Tactic Summary is enabled — rendered between Summary and Evergreen. */
  traffickingStatus?: TraffickingStatusBlock | null;
  tactics: TacticReport[];
};

// ─── Title constants (format is constant; campaign/tactic are dynamic) ───────

const TITLE_PREFIX = "[TDA] Toyota - ";
const TITLE_SUFFIX = " - Regular MC Assets In-market Status:";

/** Maps internal tactic names to the client-facing label used in titles. */
const TACTIC_TITLE: Record<string, string> = {
  Display: "Offer Display Banners",
  "Demand Gen": "DemandGen",
  DemandGen: "DemandGen",
  Social: "Social",
  YouTube: "Digital Videos",
};

function tacticTitleLabel(tacticName: string): string {
  return TACTIC_TITLE[tacticName] ?? tacticName;
}

function buildTitle(
  campaignLabel: string,
  tacticName: string,
  titleSuffix = TITLE_SUFFIX
): string {
  return `${TITLE_PREFIX}${campaignLabel} - ${tacticTitleLabel(tacticName)}${titleSuffix}`;
}

/** Festive/cultural tactic title suffix from the user-entered stream name. */
export function festiveTacticTitleSuffix(streamName: string): string {
  return ` - ${streamName} MC Assets In-market Status:`;
}

/** Client-facing tactic title for a manually added Timeline section. */
export function buildTacticReportTitle(
  campaignLabel: string,
  tacticName: string
): string {
  return buildTitle(campaignLabel, tacticName);
}

const MONTH_PATTERN =
  /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/i;

/** True when the label already contains a 4-digit year. */
export function campaignLabelHasYear(name: string): boolean {
  return /\b(19|20)\d{2}\b/.test(name);
}

/**
 * Append or insert the campaign year for timeline titles, e.g.
 * "ITTT July" → "ITTT July 2026". Skips when a year is already present.
 */
export function formatCampaignLabelWithYear(name: string, year: number): string {
  const trimmed = name.trim();
  if (!trimmed || campaignLabelHasYear(trimmed)) return trimmed;

  const monthMatch = trimmed.match(MONTH_PATTERN);
  if (monthMatch && monthMatch.index !== undefined) {
    const insertAt = monthMatch.index + monthMatch[0].length;
    return `${trimmed.slice(0, insertAt)} ${year}${trimmed.slice(insertAt)}`.trim();
  }

  return `${trimmed} ${year}`;
}

/** Prefer campaign dates; fall back to earliest live-event year. */
export function resolveCampaignYear(
  campaign: { start_date: string | null; end_date: string | null },
  eventDayKeys: string[] = []
): number {
  for (const iso of [campaign.start_date, campaign.end_date]) {
    if (!iso) continue;
    const y = Number(iso.slice(0, 4));
    if (y >= 2000 && y <= 2100) return y;
  }

  const eventYears = eventDayKeys
    .map((k) => Number(k.slice(0, 4)))
    .filter((y) => y >= 2000 && y <= 2100);
  if (eventYears.length > 0) return Math.min(...eventYears);

  return new Date().getFullYear();
}

// ─── Timezone constant ────────────────────────────────────────────────────────

/** All campaign dates use Eastern Canada time (covers ON, QC, ATL markets). */
export const CAMPAIGN_TZ = "America/Toronto";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Display label when every configured language for a nameplate goes live on the same date. */
export const ALL_LANG_LABEL = "All Lang";

export function isAllLangLanguages(value: string): boolean {
  return value.trim() === ALL_LANG_LABEL;
}

/** Strip a trailing "[Audience]" suffix for clean client-facing display. */
export function stripAudience(name: string): string {
  return name.replace(/\s*\[.+\]$/, "").trim();
}

/** Eastern Canada date key (YYYY-MM-DD) for grouping events by day. */
function dayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/**
 * Format a YYYY-MM-DD day key → "Jun 12 (Fri)" using Eastern Canada timezone.
 * July uses the full month name ("July"); Thursday uses "Thurs".
 * We anchor to noon UTC so the date is always within the same Eastern day
 * regardless of DST offset (UTC-4 summer / UTC-5 winter).
 */
export function formatDate(key: string): string {
  const d = new Date(`${key}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return key;
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    weekday: "short",
    timeZone: CAMPAIGN_TZ,
  });
  const parts = fmt.formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const monthNum = Number(key.slice(5, 7));
  const month = monthNum === 7 ? "July" : get("month");
  const weekday = get("weekday") === "Thu" ? "Thurs" : get("weekday");
  return `${month} ${get("day")} (${weekday})`;
}

/** Oxford-style join for nameplates / regions: ["A"]→"A", ["A","B"]→"A & B". */
function oxford(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} & ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} & ${items[items.length - 1]}`;
}

/** Comma-separated language list — never uses "&". */
function commaList(items: string[]): string {
  return items.join(", ");
}

/**
 * Canonical language order for timeline rows and signatures.
 * Must stay stable regardless of database return order.
 */
export const TIMELINE_LANGUAGE_ORDER = [
  "CHS",
  "CHT",
  "FIL",
  "HIN",
  "PUN",
  "SPN",
  "ARB",
  "FRS",
] as const;

/** Rank for sorting language codes; unknown codes sort after known ones. */
export function languageSortRank(code: string): number {
  const i = TIMELINE_LANGUAGE_ORDER.indexOf(
    code as (typeof TIMELINE_LANGUAGE_ORDER)[number]
  );
  return i === -1 ? TIMELINE_LANGUAGE_ORDER.length + 1 : i;
}

/** Sort language codes into canonical timeline order. */
export function sortLanguagesCanonical(langs: string[]): string[] {
  return [...langs].sort((a, b) => {
    const r = languageSortRank(a) - languageSortRank(b);
    return r !== 0 ? r : a.localeCompare(b);
  });
}

/** Key for campaign-structure nameplate ordering (Builder / Structure sequence). */
export function structureNameplateOrderKey(
  campaignStructureId: string,
  nameplateName: string
): string {
  return `${campaignStructureId}\u0000${stripAudience(nameplateName)}`;
}

function nameplateSortRank(
  campaignStructureId: string | undefined,
  nameplateName: string,
  nameplateOrderByKey: Map<string, number> | undefined
): number {
  if (!campaignStructureId || !nameplateOrderByKey) return Number.MAX_SAFE_INTEGER;
  return (
    nameplateOrderByKey.get(
      structureNameplateOrderKey(campaignStructureId, nameplateName)
    ) ?? Number.MAX_SAFE_INTEGER
  );
}

/** Deterministic ordering for timeline events within one (tactic, region) group. */
export function compareTimelineEvents(
  a: TimelineEvent,
  b: TimelineEvent,
  nameplateOrderByKey?: Map<string, number>
): number {
  const dayA = dayKey(a.changedAt);
  const dayB = dayKey(b.changedAt);
  if (dayA !== dayB) return dayA.localeCompare(dayB);

  const npA = stripAudience(a.nameplateName);
  const npB = stripAudience(b.nameplateName);
  const npRank =
    nameplateSortRank(a.campaignStructureId, npA, nameplateOrderByKey) -
    nameplateSortRank(b.campaignStructureId, npB, nameplateOrderByKey);
  if (npRank !== 0) return npRank;
  if (npA !== npB) return npA.localeCompare(npB);

  const langRank = languageSortRank(a.languageCode) - languageSortRank(b.languageCode);
  if (langRank !== 0) return langRank;

  return a.trackerItemId.localeCompare(b.trackerItemId);
}

/** Stable signature string from normalized built rows. */
export function buildRowSignature(rows: BuiltRow[]): string {
  return rows.map((r) => `${r.nameplates}|${r.languages}|${r.date}`).join("\n");
}

/** Lookup key for configured languages per (campaign, tactic, region, nameplate). */
export function nameplateLangConfigKey(
  campaignId: string,
  tacticId: string,
  regionLeaf: string,
  nameplateName: string
): string {
  return `${campaignId}\u0000${tacticId}\u0000${regionLeaf}\u0000${stripAudience(nameplateName)}`;
}

function isAllLangGroup(
  liveLangs: string[],
  nameplateNames: string[],
  dayEvents: TimelineEvent[],
  configuredLangsByKey: Map<string, Set<string>> | undefined
): boolean {
  if (!configuredLangsByKey || nameplateNames.length === 0) return false;
  return nameplateNames.every((np) => {
    const evt = dayEvents.find((e) => stripAudience(e.nameplateName) === np);
    if (!evt) return false;
    const configured = configuredLangsByKey.get(
      nameplateLangConfigKey(evt.campaignId, evt.tacticId, evt.regionLeaf, np)
    );
    if (!configured || configured.size === 0) return false;
    if (liveLangs.length !== configured.size) return false;
    return liveLangs.every((l) => configured.has(l));
  });
}

/** Format languages for a grouped row after existing grouping is complete. */
function formatLanguagesForRow(
  liveLangs: string[],
  nameplateNames: string[],
  dayEvents: TimelineEvent[],
  configuredLangsByKey: Map<string, Set<string>> | undefined
): string {
  const ordered = sortLanguagesCanonical(liveLangs);
  if (isAllLangGroup(ordered, nameplateNames, dayEvents, configuredLangsByKey)) {
    return ALL_LANG_LABEL;
  }
  return commaList(ordered);
}

/** Preferred tactic ordering for stacking the per-tactic reports. */
const TACTIC_ORDER = ["Display", "Demand Gen", "DemandGen", "Social", "YouTube"];
function tacticRank(name: string): number {
  const i = TACTIC_ORDER.indexOf(name);
  return i === -1 ? TACTIC_ORDER.length : i;
}

const IN_MARKET_STATUS_TAIL = " MC Assets In-market Status:";

/** Client-facing tactic label from a generated Regular or Festive title. */
export function tacticLabelFromGeneratedTitle(title: string): string {
  const tail = title.lastIndexOf(IN_MARKET_STATUS_TAIL);
  const beforeStatus = tail >= 0 ? title.slice(0, tail) : title;
  const streamDash = beforeStatus.lastIndexOf(" - ");
  const withoutStream = streamDash >= 0 ? beforeStatus.slice(0, streamDash) : beforeStatus;
  const tacticDash = withoutStream.lastIndexOf(" - ");
  return tacticDash >= 0 ? withoutStream.slice(tacticDash + 3) : withoutStream;
}

function titleLabelRank(label: string): number {
  const internal =
    Object.entries(TACTIC_TITLE).find(([, value]) => value === label)?.[0] ??
    label;
  return tacticRank(internal);
}

/**
 * Regular tactic, then that tactic's Festive section, in existing tactic order.
 * Unmatched Festive tactics keep their relative order at the correct rank.
 */
export function interleaveRegularAndFestiveTactics(
  regular: TacticReport[],
  festive: TacticReport[]
): TacticReport[] {
  const labels = new Map<string, { regular: TacticReport[]; festive: TacticReport[] }>();
  const order: string[] = [];

  function bucket(title: string): { regular: TacticReport[]; festive: TacticReport[] } {
    const label = tacticLabelFromGeneratedTitle(title);
    let entry = labels.get(label);
    if (!entry) {
      entry = { regular: [], festive: [] };
      labels.set(label, entry);
      order.push(label);
    }
    return entry;
  }

  for (const tactic of regular) bucket(tactic.title).regular.push(tactic);
  for (const tactic of festive) bucket(tactic.title).festive.push(tactic);

  order.sort((a, b) => {
    const rank = titleLabelRank(a) - titleLabelRank(b);
    return rank !== 0 ? rank : a.localeCompare(b);
  });

  const out: TacticReport[] = [];
  for (const label of order) {
    const entry = labels.get(label);
    if (!entry) continue;
    out.push(...entry.regular, ...entry.festive);
  }
  return out;
}

let idCounter = 0;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${idCounter}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Generate an id for new rows/blocks created during editing. */
export function newReportId(prefix: string): string {
  return nextId(prefix);
}

// ─── Internal build structures ───────────────────────────────────────────────

type BuiltRow = {
  nameplates: string;
  languages: string;
  date: string;
  /** day key used for ordering. */
  dayKey: string;
};

type SubBlock = {
  campaignId: string;
  tacticId: string;
  tacticName: string;
  regionParent: string | null;
  regionLeaf: string;
  rows: BuiltRow[];
  /** signature of the row content for combining identical sub-regions. */
  signature: string;
  earliestDay: string;
  latestDay: string;
  fullyReached: boolean;
};

// ─── Core builder ────────────────────────────────────────────────────────────

export function buildTimelineReport(
  events: TimelineEvent[],
  coverages: Coverage[],
  options: {
    campaignLabel: string;
    /** leaf region name → template sort order (for stable ordering). */
    regionOrder: Record<string, number>;
    /**
     * All configured language codes per (campaign, tactic, region, nameplate).
     * Used only for display formatting ("All Lang") after grouping.
     */
    configuredLangsByKey?: Map<string, Set<string>>;
    /**
     * Nameplate sequence per structure from `campaign_structure_nameplates`
     * (Campaign Builder order). Key: structureId + nameplate name.
     */
    nameplateOrderByKey?: Map<string, number>;
    /**
     * Ordered leaf regions per (campaign, tactic, parent) from campaign_structures.
     * Key: structureSiblingsKey(campaignId, tacticId, parent).
     */
    structureLeavesByKey?: Map<string, string[]>;
    /**
     * Live tracker counts and go-live dates per region heading scope.
     * Key: headingScopeKey(...).
     */
    headingLiveStatusByKey?: Map<string, HeadingLiveStatus>;
    /** Defaults to Regular MC Assets In-market Status. */
    titleSuffix?: string;
  }
): TimelineReport {
  // De-dupe to the latest event per tracker item (an item may go live twice).
  const latestByItem = new Map<string, TimelineEvent>();
  for (const e of events) {
    const prev = latestByItem.get(e.trackerItemId);
    if (!prev || new Date(e.changedAt) > new Date(prev.changedAt)) {
      latestByItem.set(e.trackerItemId, e);
    }
  }
  const deduped = Array.from(latestByItem.values());

  const coverageByKey = new Map<string, Coverage>();
  for (const c of coverages) {
    coverageByKey.set(`${c.tacticId}\u0000${c.regionLeaf}`, c);
  }

  // Group events by (tactic, leaf region).
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of deduped) {
    const key = `${e.tacticId}\u0000${e.regionLeaf}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(e);
  }

  // Build a SubBlock per (tactic, leaf region).
  const subBlocks: SubBlock[] = [];
  for (const [key, groupEvents] of groups) {
    const sample = groupEvents[0];
    const orderedEvents = groupEvents
      .slice()
      .sort((a, b) => compareTimelineEvents(a, b, options.nameplateOrderByKey));
    const rows = buildRows(
      orderedEvents,
      options.configuredLangsByKey,
      options.nameplateOrderByKey
    );
    const days = rows.map((r) => r.dayKey).sort();
    const cov = coverageByKey.get(key);
    subBlocks.push({
      campaignId: sample.campaignId,
      tacticId: sample.tacticId,
      tacticName: sample.tacticName,
      regionParent: sample.regionParent,
      regionLeaf: sample.regionLeaf,
      rows,
      signature: buildRowSignature(rows),
      earliestDay: days[0] ?? "",
      latestDay: days[days.length - 1] ?? "",
      fullyReached: cov ? cov.total > 0 && cov.reached >= cov.total : false,
    });
  }

  // Group sub-blocks into tactic reports.
  const byTactic = new Map<string, SubBlock[]>();
  for (const sb of subBlocks) {
    if (!byTactic.has(sb.tacticId)) byTactic.set(sb.tacticId, []);
    byTactic.get(sb.tacticId)!.push(sb);
  }

  const tactics: TacticReport[] = Array.from(byTactic.values())
    .sort((a, b) => {
      const r = tacticRank(a[0].tacticName) - tacticRank(b[0].tacticName);
      return r !== 0 ? r : a[0].tacticName.localeCompare(b[0].tacticName);
    })
    .map((blocks) => ({
      id: nextId("tac"),
      title: buildTitle(
        options.campaignLabel,
        blocks[0].tacticName,
        options.titleSuffix
      ),
      regions: buildRegionBlocks(blocks, options.regionOrder, {
        structureLeavesByKey: options.structureLeavesByKey,
        headingLiveStatusByKey: options.headingLiveStatusByKey,
      }),
    }));

  return { generatedAt: new Date().toISOString(), tactics };
}

/**
 * Group sub-blocks into region headings using campaign structure geography.
 * Row content is unchanged — only headings and date labels are assigned here.
 */
function buildRegionBlocks(
  blocks: SubBlock[],
  _regionOrder: Record<string, number>,
  options: {
    structureLeavesByKey?: Map<string, string[]>;
    headingLiveStatusByKey?: Map<string, HeadingLiveStatus>;
  }
): ReportRegionBlock[] {
  const result: Array<{ order: number; block: ReportRegionBlock }> = [];
  const combinedGroups = new Map<string, SubBlock[]>();

  for (const sb of blocks) {
    const rule = timelineRegionRule(sb.regionParent);

    if (rule === "combined" && sb.regionParent) {
      const key = `${sb.campaignId}\u0000${sb.tacticId}\u0000${sb.regionParent}`;
      if (!combinedGroups.has(key)) combinedGroups.set(key, []);
      combinedGroups.get(key)!.push(sb);
      continue;
    }

    const heading =
      rule === "separate" && sb.regionParent
        ? `${sb.regionParent} (${sb.regionLeaf})`
        : sb.regionLeaf;
    const scopeKey = headingScopeKey(
      sb.campaignId,
      sb.tacticId,
      sb.regionParent,
      sb.regionLeaf
    );

    result.push({
      order: timelineRegionDisplayOrder(sb.regionLeaf, sb.regionParent),
      block: {
        id: nextId("reg"),
        heading,
        dateLabel: dateLabelFor(scopeKey, options.headingLiveStatusByKey, [sb]),
        rows: sb.rows.map(toReportRow),
      },
    });
  }

  for (const [groupKey, members] of combinedGroups) {
    const parts = groupKey.split("\u0000");
    const campaignId = parts[0];
    const tacticId = parts[1];
    const parent = parts[2];
    const sortedMembers = members
      .slice()
      .sort(
        (a, b) =>
          timelineSubregionSortRank(a.regionLeaf) -
          timelineSubregionSortRank(b.regionLeaf)
      );
    const subs = sortTimelineSubregionsPresent(
      sortedMembers.map((m) => m.regionLeaf)
    );
    const scopeKey = headingScopeKey(campaignId, tacticId, parent, "");

    result.push({
      order: Math.min(
        ...sortedMembers.map((m) =>
          timelineRegionDisplayOrder(m.regionLeaf, parent)
        )
      ),
      block: {
        id: nextId("reg"),
        heading: `${parent} (${oxford(subs)})`,
        dateLabel: dateLabelFor(scopeKey, options.headingLiveStatusByKey, sortedMembers),
        rows: sortedMembers[0].rows.map(toReportRow),
      },
    });
  }

  return result.sort((a, b) => a.order - b.order).map((r) => r.block);
}

function dateLabelFor(
  scopeKey: string,
  headingLiveStatusByKey: Map<string, HeadingLiveStatus> | undefined,
  members: SubBlock[]
): string {
  const status = headingLiveStatusByKey?.get(scopeKey);
  if (status) {
    const allLive = status.total > 0 && status.live >= status.total;
    const distinctDates = [...new Set(status.liveDates)].sort();
    if (allLive && distinctDates.length === 1) {
      return `Fully live by ${formatDate(distinctDates[0])}`;
    }
    const earliestLive = distinctDates[0];
    if (earliestLive) {
      return `${formatDate(earliestLive)} onwards`;
    }
  }

  const earliest = members.map((m) => m.earliestDay).filter(Boolean).sort();
  const day = earliest[0] ?? "";
  return day ? `${formatDate(day)} onwards` : "";
}

function toReportRow(r: BuiltRow): ReportRow {
  return {
    id: nextId("row"),
    kind: "item",
    nameplates: r.nameplates,
    languages: r.languages,
    date: r.date,
  };
}

/**
 * Build the merged rows for one (tactic, leaf-region) bucket.
 *
 * Within each day:
 *   1. collect each nameplate's languages (first-seen order),
 *   2. combine nameplates that share an identical language set,
 *   3. join all nameplate/language groups for that day into one row:
 *      "Oxford(np) (langs), Oxford(np) (langs), … - date".
 * Rows are ordered chronologically; the user can reorder in Edit mode.
 */
function buildRows(
  events: TimelineEvent[],
  configuredLangsByKey?: Map<string, Set<string>>,
  nameplateOrderByKey?: Map<string, number>
): BuiltRow[] {
  const byDay = new Map<string, TimelineEvent[]>();
  for (const e of events) {
    const k = dayKey(e.changedAt);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(e);
  }

  const rows: BuiltRow[] = [];
  const days = Array.from(byDay.keys()).sort();

  for (const day of days) {
    const dayEvents = byDay
      .get(day)!
      .slice()
      .sort((a, b) => compareTimelineEvents(a, b, nameplateOrderByKey));

    // Campaign Builder nameplate order → canonical language lists per nameplate.
    const npOrder: string[] = [];
    const npLangs = new Map<string, string[]>();
    for (const e of dayEvents) {
      const np = stripAudience(e.nameplateName);
      if (!npLangs.has(np)) {
        npLangs.set(np, []);
        npOrder.push(np);
      }
      const langs = npLangs.get(np)!;
      if (!langs.includes(e.languageCode)) langs.push(e.languageCode);
    }

    npOrder.sort((a, b) => {
      const sampleA = dayEvents.find((e) => stripAudience(e.nameplateName) === a);
      const sampleB = dayEvents.find((e) => stripAudience(e.nameplateName) === b);
      const rank =
        nameplateSortRank(sampleA?.campaignStructureId, a, nameplateOrderByKey) -
        nameplateSortRank(sampleB?.campaignStructureId, b, nameplateOrderByKey);
      return rank !== 0 ? rank : a.localeCompare(b);
    });

    for (const np of npOrder) {
      npLangs.set(np, sortLanguagesCanonical(npLangs.get(np)!));
    }

    // Group nameplates by identical language SET; order groups by nameplate rank.
    type SigGroup = { names: string[]; langs: string[]; order: number };
    const sigGroups = new Map<string, SigGroup>();
    for (const np of npOrder) {
      const langs = npLangs.get(np)!;
      const sig = sortLanguagesCanonical(langs).join("|");
      const sample = dayEvents.find((e) => stripAudience(e.nameplateName) === np);
      const order = nameplateSortRank(
        sample?.campaignStructureId,
        np,
        nameplateOrderByKey
      );
      if (!sigGroups.has(sig)) {
        sigGroups.set(sig, { names: [], langs, order });
      }
      const g = sigGroups.get(sig)!;
      g.names.push(np);
      g.order = Math.min(g.order, order);
    }

    const sigOrder = Array.from(sigGroups.entries())
      .sort(([, a], [, b]) => a.order - b.order || a.names[0].localeCompare(b.names[0]))
      .map(([sig]) => sig);

    const daySegments: string[] = [];
    for (const sig of sigOrder) {
      const g = sigGroups.get(sig)!;
      g.names.sort((a, b) => {
        const sampleA = dayEvents.find((e) => stripAudience(e.nameplateName) === a);
        const sampleB = dayEvents.find((e) => stripAudience(e.nameplateName) === b);
        const rank =
          nameplateSortRank(sampleA?.campaignStructureId, a, nameplateOrderByKey) -
          nameplateSortRank(sampleB?.campaignStructureId, b, nameplateOrderByKey);
        return rank !== 0 ? rank : a.localeCompare(b);
      });
      const npLabel = oxford(g.names);
      const langs = formatLanguagesForRow(
        g.langs,
        g.names,
        dayEvents,
        configuredLangsByKey
      );
      daySegments.push(langs ? `${npLabel} (${langs})` : npLabel);
    }

    if (daySegments.length > 0) {
      rows.push({
        nameplates: daySegments.join(", "),
        languages: "",
        date: formatDate(day),
        dayKey: day,
      });
    }
  }

  return rows;
}
