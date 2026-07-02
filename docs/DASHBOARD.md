# Dashboard

The Dashboard provides real-time KPI aggregation across all active campaigns.

---

## Route

**URL**: `/dashboard`

**Server page**: `app/(protected)/dashboard/page.tsx`

**Client component**: `components/dashboard-client.tsx`

**Chart components**: `components/dashboard-charts.tsx`

**Pure helpers**: `lib/dashboard-stats.ts`

---

## Architecture

The Dashboard is split into server and client layers:

```
Server (dashboard/page.tsx)
  ├── 3-round parallel fetch from Supabase
  ├── Flatten into DashItem[] (type, regionParent, tactic, status)
  ├── Pre-aggregate TrendCount[] (type, day, count)
  └── Pass to DashboardClient as props

Client (dashboard-client.tsx)
  ├── Scope filter (All / specific campaign type)
  ├── filterItems() → scoped DashItem[]
  ├── calculateOverallStats()
  ├── calculateTacticStats()
  ├── calculateRegionStats()
  ├── calculateMatrixStats()
  ├── calculatePendingByRegion()
  └── calculateTimelineTrend()
```

All aggregation functions in `lib/dashboard-stats.ts` are **pure** (no React, no Supabase). The client calls them inside `useMemo` hooks.

---

## Server Data Fetching

Three rounds of parallel queries:

### Round 1 (Parallel)
- `campaigns` — active campaigns only (`status = 'active'`)
- `campaign_types` — all active campaign types (for selector order)
- `campaign_type_regions` — for region rollup (leaf → parent mapping)

### Round 2
- `campaign_structures` — for all active campaigns (joins `tactics(name)`)

### Round 3 (Parallel)
- `campaign_tracker_items` — status for all structures
- `campaign_tracker_history` — `new_status = 'live'` rows for the trend chart

---

## DashItem Shape

The server flattens all data into a simple array:

```typescript
type DashItem = {
  type: string;        // campaign type name (e.g. "P&S")
  regionParent: string; // rolled-up parent region (e.g. "CEN", "PAC")
  tactic: string;      // tactic name (e.g. "Display", "Social")
  status: ItemStatus;  // "live" | "pending" | "approval"
};
```

`regionParent` is resolved by looking up `parentByTypeLeaf`: if a structure's `region_name` is a leaf with a parent (e.g. "OTDA" → parent "CEN"), the parent is used. Otherwise the leaf itself.

`status` is normalized from DB values: `approval_pending → "approval"`, `live → "live"`, everything else → `"pending"`.

---

## Status Normalization

```typescript
export function normalizeStatus(raw: string): ItemStatus {
  if (raw === "live") return "live";
  if (raw === "approval_pending") return "approval";
  return "pending";
}
```

**Critical**: `approval` is NOT counted in completion. `pct = live / total`.

---

## Scope Filter

The campaign type selector at the top of the Dashboard filters all data:

- **"All Campaigns (Overall)"** → all `DashItem[]` items
- **A specific campaign type** → only items where `item.type === selectedType`

```typescript
export function filterItems(items: DashItem[], scope: string): DashItem[] {
  return scope === OVERALL ? items : items.filter((i) => i.type === scope);
}
```

`OVERALL = "__ALL__"` is the sentinel value.

---

## Layout: 3 × 2 Grid

Six equal cards in two rows:

### Row 1

| Card | Data source |
|---|---|
| **Overall Progress** | `calculateOverallStats()` + DonutChart |
| **Tactic Overview** | `calculateTacticStats()` |
| **Region Overview** | `calculateRegionStats()` |

### Row 2

| Card | Data source |
|---|---|
| **Daily Go-Live Trend** | `calculateTimelineTrend()` + LineChart |
| **Pending Work by Region** | `calculatePendingByRegion()` |
| **Region × Tactic Matrix** | `calculateMatrixStats()` |

---

## Card: Overall Progress

Shows:
1. **Donut chart** (size 120) with three segments: Live/Active (red), Pending (black), Approval Pending (grey)
2. **DonutLegend** — each segment with count + percentage
3. **KPI boxes** — 4 bordered boxes in a horizontal row:

| KPI | Formula | Icon |
|---|---|---|
| Total Ads | `overall.total` | Layers |
| Live / Active | `overall.live` | CircleCheck |
| Pending | `overall.pending` | Clock |
| Pend. Approval | `overall.approval` | UserCheck |

---

## Aggregation Functions (lib/dashboard-stats.ts)

### calculateOverallStats(items)

```typescript
type OverallStats = { total, live, pending, approval, pct };
```

`pct = (live / total) * 100`

### calculateTacticStats(items, tacticOrder)

Returns `CompletionRow[]` sorted by `PREFERRED_TACTIC_ORDER`:

```typescript
type CompletionRow = { name, live, total, pct };
```

### calculateRegionStats(items, regionOrder)

Same shape as tactic stats, grouped by `regionParent`.

`regionOrder` is derived server-side from `campaign_type_regions.sort_order`.

### calculateMatrixStats(items, tacticOrder, regionOrder)

Returns a 2D matrix:

```typescript
type Matrix = {
  tactics: string[];    // column headers
  rows: MatrixRow[];    // one per region
};
type MatrixRow = {
  region: string;
  cells: (MatrixCell | null)[];  // null = no data for that region×tactic
};
type MatrixCell = { live, total, pct };
```

Color tiers: `≥80% → red (high)`, `60–79% → black (mid)`, `<60% → grey (low)`

### calculatePendingByRegion(items)

Returns only **strictly pending** items (not approval_pending):

```typescript
type PendingByRegion = {
  rows: PendingRegionRow[];  // sorted highest-first
  total: number;
};
type PendingRegionRow = { name, pending, pctOfTotal };
```

`pctOfTotal` = `pending / total_pending_ads * 100`

### calculateTimelineTrend(counts, scope, windowDays = 14)

Builds a continuous daily series from `TrendCount[]`:

```typescript
type TrendPoint = { day: string; label: string; count: number };
```

- Filters by scope
- Fills gaps (days with 0 go-lives still appear)
- Window: last `windowDays` days ending on the latest active day
- Labels use "Jun 15" format

---

## Chart Components (components/dashboard-charts.tsx)

### DonutChart

```tsx
<DonutChart
  segments={DonutSegment[]}  // { label, value, color }
  centerTop={string}         // e.g. "37.1%"
  centerBottom={string}      // e.g. "Complete"
  size={120}                 // SVG dimensions
/>
```

SVG-based, pure CSS animation on mount.

### DonutLegend

```tsx
<DonutLegend
  segments={DonutSegment[]}
  counts={{ value: number; pctOfTotal: number }[]}
/>
```

Renders color dot + label + count + "(%)" for each segment.

### LineChart

```tsx
<LineChart points={TrendPoint[]} />
```

SVG line chart with data point labels, grid lines, Y-axis labels.

---

## Colors

```typescript
const COLOR_LIVE = "var(--primary)";      // red
const COLOR_PENDING = "var(--foreground)"; // black
const COLOR_APPROVAL = "var(--border)";   // light grey
```

All colors use CSS custom properties — no hardcoded hex values.

---

## Tactic Ordering in Dashboard

```typescript
const PREFERRED_TACTIC_ORDER = ["Demand Gen", "Display", "YouTube", "Social", "3P Tags"];
```

Note: This order differs from the Campaign Builder's `TACTIC_DISPLAY_ORDER` ("Display" first there). This is intentional — the Dashboard shows Demand Gen first as it's the highest-volume tactic in live campaigns.

---

## Region Ordering

Region order for the Overview and Matrix cards is derived from `campaign_type_regions.sort_order`, so it matches the template's intended display order:

```typescript
const regionOrder = [...bucketMinOrder.entries()]
  .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
  .map(([bucket]) => bucket);
```

`bucketMinOrder` takes the minimum `sort_order` across all leaf regions within a parent bucket.

---

## "Last Updated" Label

The server generates the label at render time using a deterministic format:

```typescript
function formatUpdatedLabel(iso: string): string
// Example: "Jun 29, 2026 02:42 AM"
```

Formatted on the server and passed as a pre-rendered string to avoid locale hydration mismatches between server (UTC) and client (user's timezone).

---

## Empty State

If no active campaigns have tracker items, the Dashboard shows:

> "No tracker data for active campaigns yet."

If a specific campaign type is selected with no data:

> "No tracker data for P&S yet."

---

## Important Rules

1. **No mutations** — Dashboard is 100% read-only
2. **No duplicate calculations** — all KPIs come from `lib/dashboard-stats.ts` pure functions
3. **Scope consistency** — all 6 cards always reflect the same scope filter
4. **Do not change aggregation logic** without explicit approval — numbers must match the team's expectations
