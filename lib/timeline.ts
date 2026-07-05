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
 *     • ATL: Fully Live by Jun 17 (Wed)
 *         ○ ...
 *
 * One titled report is produced per Tactic. The report is a *temporary working
 * document*: it is never persisted and never mutates Tracker / Structure /
 * History data. The Timeline Workspace lets the user edit it in-memory.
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
};

/**
 * Per (tactic, leaf-region) coverage used to decide "Fully Live by" vs
 * "onwards": how many tracker items exist in total vs how many have reached
 * the target status.
 */
export type Coverage = {
  tacticId: string;
  regionLeaf: string;
  total: number;
  reached: number;
};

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
  /** Right side, e.g. "Jun 12 (Fri) onwards" / "Fully Live by Jun 17 (Wed)". */
  dateLabel: string;
  rows: ReportRow[];
};

export type TacticReport = {
  id: string;
  /** Full title line. Editable. */
  title: string;
  regions: ReportRegionBlock[];
};

export type TimelineReport = {
  generatedAt: string;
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

function buildTitle(campaignLabel: string, tacticName: string): string {
  return `${TITLE_PREFIX}${campaignLabel} - ${tacticTitleLabel(tacticName)}${TITLE_SUFFIX}`;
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
  return `${get("month")} ${get("day")} (${get("weekday")})`;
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
  if (isAllLangGroup(liveLangs, nameplateNames, dayEvents, configuredLangsByKey)) {
    return ALL_LANG_LABEL;
  }
  return commaList(liveLangs);
}

/** Preferred tactic ordering for stacking the per-tactic reports. */
const TACTIC_ORDER = ["Display", "Demand Gen", "DemandGen", "Social", "YouTube"];
function tacticRank(name: string): number {
  const i = TACTIC_ORDER.indexOf(name);
  return i === -1 ? TACTIC_ORDER.length : i;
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
    const rows = buildRows(groupEvents, options.configuredLangsByKey);
    const days = rows.map((r) => r.dayKey).sort();
    const cov = coverageByKey.get(key);
    subBlocks.push({
      tacticId: sample.tacticId,
      tacticName: sample.tacticName,
      regionParent: sample.regionParent,
      regionLeaf: sample.regionLeaf,
      rows,
      signature: rows.map((r) => `${r.nameplates}|${r.languages}|${r.date}`).join("\n"),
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
      title: buildTitle(options.campaignLabel, blocks[0].tacticName),
      regions: buildRegionBlocks(blocks, options.regionOrder),
    }));

  return { generatedAt: new Date().toISOString(), tactics };
}

/**
 * Combine sub-regions that share an identical row signature under one header,
 * and produce ordered region blocks with the correct date label.
 */
function buildRegionBlocks(
  blocks: SubBlock[],
  regionOrder: Record<string, number>
): ReportRegionBlock[] {
  // Partition: blocks with a parent are combinable; top-level regions stand alone.
  const combineGroups = new Map<string, SubBlock[]>(); // key = parent\0signature
  const standalone: SubBlock[] = [];

  for (const sb of blocks) {
    if (sb.regionParent) {
      const key = `${sb.regionParent}\u0000${sb.signature}`;
      if (!combineGroups.has(key)) combineGroups.set(key, []);
      combineGroups.get(key)!.push(sb);
    } else {
      standalone.push(sb);
    }
  }

  const result: Array<{ order: number; block: ReportRegionBlock }> = [];

  for (const members of combineGroups.values()) {
    const parent = members[0].regionParent!;
    // Order sub-regions within the header by their template order.
    const subs = members
      .slice()
      .sort((a, b) => orderOf(a.regionLeaf, regionOrder) - orderOf(b.regionLeaf, regionOrder))
      .map((m) => m.regionLeaf);

    const heading = `${parent} (${oxford(subs)})`;
    const order = Math.min(...members.map((m) => orderOf(m.regionLeaf, regionOrder)));
    result.push({
      order,
      block: {
        id: nextId("reg"),
        heading,
        dateLabel: dateLabelFor(members),
        rows: members[0].rows.map(toReportRow),
      },
    });
  }

  for (const sb of standalone) {
    result.push({
      order: orderOf(sb.regionLeaf, regionOrder),
      block: {
        id: nextId("reg"),
        heading: sb.regionLeaf,
        dateLabel: dateLabelFor([sb]),
        rows: sb.rows.map(toReportRow),
      },
    });
  }

  return result.sort((a, b) => a.order - b.order).map((r) => r.block);
}

function dateLabelFor(members: SubBlock[]): string {
  const allReached = members.every((m) => m.fullyReached);
  if (allReached) {
    const latest = members.map((m) => m.latestDay).filter(Boolean).sort();
    const day = latest[latest.length - 1] ?? "";
    return day ? `Fully Live by ${formatDate(day)}` : "";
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

function orderOf(name: string, regionOrder: Record<string, number>): number {
  return regionOrder[name] ?? Number.MAX_SAFE_INTEGER;
}

/**
 * Build the merged rows for one (tactic, leaf-region) bucket.
 *
 * Within each day:
 *   1. collect each nameplate's languages (first-seen order),
 *   2. combine nameplates that share an identical language set,
 *   3. emit "Oxford(nameplates) (languages) - date".
 * Rows are ordered chronologically; the user can reorder in Edit mode.
 */
function buildRows(
  events: TimelineEvent[],
  configuredLangsByKey?: Map<string, Set<string>>
): BuiltRow[] {
  // events arrive ordered by changedAt asc (preserves first-seen ordering).
  const byDay = new Map<string, TimelineEvent[]>();
  for (const e of events) {
    const k = dayKey(e.changedAt);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push(e);
  }

  const rows: BuiltRow[] = [];
  const days = Array.from(byDay.keys()).sort();

  for (const day of days) {
    const dayEvents = byDay.get(day)!;

    // nameplate (first-seen order) → ordered unique languages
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

    // Group nameplates by identical language SET (signature), preserving
    // first-seen order of both groups and their member nameplates.
    const sigOrder: string[] = [];
    const sigGroups = new Map<string, { names: string[]; langs: string[] }>();
    for (const np of npOrder) {
      const langs = npLangs.get(np)!;
      const sig = langs.slice().sort().join("|");
      if (!sigGroups.has(sig)) {
        sigGroups.set(sig, { names: [], langs });
        sigOrder.push(sig);
      }
      sigGroups.get(sig)!.names.push(np);
    }

    for (const sig of sigOrder) {
      const g = sigGroups.get(sig)!;
      rows.push({
        nameplates: oxford(g.names),
        languages: formatLanguagesForRow(
          g.langs,
          g.names,
          dayEvents,
          configuredLangsByKey
        ),
        date: formatDate(day),
        dayKey: day,
      });
    }
  }

  return rows;
}
