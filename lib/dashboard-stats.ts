/**
 * Dashboard — centralized aggregation helpers.
 *
 * Pure and framework-free (no React, no Supabase). The server page loads a
 * single flat dataset for every ACTIVE campaign once; the client filters by
 * scope (Overall / a campaign type) and feeds the result through these helpers.
 * Every Dashboard widget consumes one of these functions so calculations are
 * never duplicated inside UI components.
 *
 * Status model (campaign_tracker_items.status):
 *   live              → completed (excluded from pending creative work)
 *   approval_pending  → still requires work (included in pending creative work)
 *   pending           → still requires work (included in pending creative work)
 *
 * Completion metrics (donut, tactic/region overview) use live / total only.
 * Pending Creative Requirements includes every non-live item.
 */

/** Normalized dashboard status derived from campaign_tracker_items.status. */
export type ItemStatus = "live" | "pending" | "approval";

/** One tracker item, flattened for the dashboard. No ids — widgets only count. */
export type DashItem = {
  /** campaign_type name (selector scope). */
  type: string;
  /** Rolled-up parent region (CEN / PAC / …) or the leaf when it has no parent. */
  regionParent: string;
  /** Tactic name (e.g. "Demand Gen"). */
  tactic: string;
  status: ItemStatus;
};

/** Pre-aggregated go-live count for one (type, day) pair. */
export type TrendCount = { type: string; day: string; count: number };

/** Sentinel scope meaning "all active campaigns". */
export const OVERALL = "__ALL__";

/** Normalize a raw DB status string to the dashboard's 3-state model. */
export function normalizeStatus(raw: string): ItemStatus {
  if (raw === "live") return "live";
  if (raw === "approval_pending") return "approval";
  return "pending";
}

/** Completed for completion % and go-live metrics — live only. */
export function isCompletedForDashboard(status: ItemStatus): boolean {
  return status === "live";
}

/**
 * Still requires creative work — shown in Pending Creative Requirements.
 * Includes pending and approval_pending (and any future non-live status).
 */
export function isPendingCreativeWork(status: ItemStatus): boolean {
  return !isCompletedForDashboard(status);
}

// ─── Scope filtering ──────────────────────────────────────────────────────────

export function filterItems(items: DashItem[], scope: string): DashItem[] {
  return scope === OVERALL ? items : items.filter((i) => i.type === scope);
}

// ─── Formatting ───────────────────────────────────────────────────────────────

/** Safe completion ratio as a percentage number (0–100). */
export function pct(live: number, total: number): number {
  return total === 0 ? 0 : (live / total) * 100;
}

/** "64.6" — one decimal place. */
export function fmtPct1(value: number): string {
  return value.toFixed(1);
}

/** "65" — integer, used by the matrix cells. */
export function fmtPctInt(value: number): string {
  return String(Math.round(value));
}

// ─── 1. Overview KPIs + Overall Progress ─────────────────────────────────────

export type OverallStats = {
  total: number;
  live: number;
  pending: number;
  approval: number;
  /** live / total (0–100). */
  pct: number;
};

export function calculateOverallStats(items: DashItem[]): OverallStats {
  let live = 0;
  let pending = 0;
  let approval = 0;
  for (const it of items) {
    if (it.status === "live") live++;
    else if (it.status === "approval") approval++;
    else pending++;
  }
  const total = items.length;
  return { total, live, pending, approval, pct: pct(live, total) };
}

// ─── 2. Completion rows (Tactic Overview / Region Overview) ───────────────────

export type CompletionRow = {
  name: string;
  live: number;
  total: number;
  /** live / total (0–100). */
  pct: number;
};

/** Order an array of names by a preferred order list, then alphabetically. */
function orderNames(names: string[], order: string[]): string[] {
  const rank = new Map(order.map((n, i) => [n, i]));
  return names.slice().sort((a, b) => {
    const ra = rank.has(a) ? rank.get(a)! : Number.MAX_SAFE_INTEGER;
    const rb = rank.has(b) ? rank.get(b)! : Number.MAX_SAFE_INTEGER;
    return ra !== rb ? ra - rb : a.localeCompare(b);
  });
}

function completionByKey(
  items: DashItem[],
  keyOf: (it: DashItem) => string,
  order: string[]
): CompletionRow[] {
  const totals = new Map<string, number>();
  const lives = new Map<string, number>();
  for (const it of items) {
    const k = keyOf(it);
    totals.set(k, (totals.get(k) ?? 0) + 1);
    if (it.status === "live") lives.set(k, (lives.get(k) ?? 0) + 1);
  }
  return orderNames([...totals.keys()], order).map((name) => {
    const total = totals.get(name) ?? 0;
    const live = lives.get(name) ?? 0;
    return { name, live, total, pct: pct(live, total) };
  });
}

export function calculateTacticStats(
  items: DashItem[],
  tacticOrder: string[] = []
): CompletionRow[] {
  return completionByKey(items, (it) => it.tactic, tacticOrder);
}

export function calculateRegionStats(
  items: DashItem[],
  regionOrder: string[] = []
): CompletionRow[] {
  return completionByKey(items, (it) => it.regionParent, regionOrder);
}

// ─── 3. Region × Tactic Matrix ────────────────────────────────────────────────

export type MatrixCell = { live: number; total: number; pct: number };
export type MatrixRow = { region: string; cells: (MatrixCell | null)[] };
export type Matrix = { tactics: string[]; rows: MatrixRow[] };

export function calculateMatrixStats(
  items: DashItem[],
  tacticOrder: string[] = [],
  regionOrder: string[] = []
): Matrix {
  const regionSet = new Set<string>();
  const tacticSet = new Set<string>();
  // key = region\0tactic
  const totals = new Map<string, number>();
  const lives = new Map<string, number>();

  for (const it of items) {
    regionSet.add(it.regionParent);
    tacticSet.add(it.tactic);
    const k = `${it.regionParent}\u0000${it.tactic}`;
    totals.set(k, (totals.get(k) ?? 0) + 1);
    if (it.status === "live") lives.set(k, (lives.get(k) ?? 0) + 1);
  }

  const tactics = orderNames([...tacticSet], tacticOrder);
  const regions = orderNames([...regionSet], regionOrder);

  const rows: MatrixRow[] = regions.map((region) => ({
    region,
    cells: tactics.map((tactic) => {
      const k = `${region}\u0000${tactic}`;
      const total = totals.get(k) ?? 0;
      if (total === 0) return null;
      const live = lives.get(k) ?? 0;
      return { live, total, pct: pct(live, total) };
    }),
  }));

  return { tactics, rows };
}

/** Matrix colour tier: red ≥80, black 60–79, grey <60. */
export type MatrixTier = "high" | "mid" | "low";
export function matrixTier(value: number): MatrixTier {
  if (value >= 80) return "high";
  if (value >= 60) return "mid";
  return "low";
}

// ─── 4. Pending Work by Region ────────────────────────────────────────────────

export type PendingRegionRow = {
  name: string;
  pending: number;
  /** share of total pending (0–100). */
  pctOfTotal: number;
};

export type PendingByRegion = {
  rows: PendingRegionRow[];
  total: number;
};

/**
 * Pending ads grouped by region, sorted highest-first. Uses the strict
 * "pending" status only (approval_pending is excluded) so the total here
 * matches the Pending KPI exactly.
 */
export function calculatePendingByRegion(items: DashItem[]): PendingByRegion {
  const byRegion = new Map<string, number>();
  let total = 0;
  for (const it of items) {
    if (it.status !== "pending") continue;
    byRegion.set(it.regionParent, (byRegion.get(it.regionParent) ?? 0) + 1);
    total++;
  }
  const rows: PendingRegionRow[] = [...byRegion.entries()]
    .map(([name, pending]) => ({
      name,
      pending,
      pctOfTotal: pct(pending, total),
    }))
    .sort((a, b) => b.pending - a.pending || a.name.localeCompare(b.name));
  return { rows, total };
}

// ─── 5. Daily Go-Live Trend ───────────────────────────────────────────────────

export type TrendPoint = { day: string; label: string; count: number };

/** "Jul 11" from a YYYY-MM-DD key (anchored at noon UTC to avoid TZ drift). */
function shortDayLabel(dayKey: string): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return dayKey;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function addDaysUTC(dayKey: string, delta: number): string {
  const d = new Date(`${dayKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Build a continuous daily series of "ads moved Live" for the scope.
 * The axis ends at the latest day with activity and spans at most `windowDays`
 * days back (but never earlier than the first day with activity), so gaps are
 * rendered as zero while the chart stays compact. Returns [] when no activity.
 */
export function calculateTimelineTrend(
  counts: TrendCount[],
  scope: string,
  windowDays = 14
): TrendPoint[] {
  const byDay = new Map<string, number>();
  for (const c of counts) {
    if (scope !== OVERALL && c.type !== scope) continue;
    byDay.set(c.day, (byDay.get(c.day) ?? 0) + c.count);
  }
  if (byDay.size === 0) return [];

  const days = [...byDay.keys()].sort();
  const first = days[0];
  const last = days[days.length - 1];
  const windowStart = addDaysUTC(last, -(windowDays - 1));
  const start = windowStart > first ? windowStart : first;

  const points: TrendPoint[] = [];
  let cursor = start;
  // Guard against pathological ranges.
  for (let i = 0; i < 366 && cursor <= last; i++) {
    points.push({
      day: cursor,
      label: shortDayLabel(cursor),
      count: byDay.get(cursor) ?? 0,
    });
    cursor = addDaysUTC(cursor, 1);
  }
  return points;
}
