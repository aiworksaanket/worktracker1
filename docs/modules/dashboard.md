# Dashboard Module

**Route:** `/dashboard` (default landing page after login)

## Purpose

Real-time KPI aggregation across all active campaigns. Answers: "How are we doing overall? Which tactics/regions are behind? What's the go-live trend?"

## Files

| File | Role |
|---|---|
| `app/(protected)/dashboard/page.tsx` | Server loader (3-round parallel fetch) |
| `components/dashboard-client.tsx` | Client UI (3×2 grid + scope filter) |
| `components/dashboard-charts.tsx` | `DonutChart`, `DonutLegend`, `LineChart` |
| `lib/dashboard-stats.ts` | Pure aggregation helpers |

## UI Layout (3×2 grid)

| Row | Card 1 | Card 2 |
|---|---|---|
| 1 | Overall Progress (donut + KPI row) | Tactic Overview (per-tactic donuts) |
| 2 | Daily Go-Live Trend (line chart) | Pending Work by Region |
| 3 | Region Overview (per-region donuts) | Region × Tactic Matrix |

## Scope Filter

- **All** — all active campaigns (`OVERALL = "__ALL__"`)
- **Per campaign type** — e.g. "P&S", "ITTT"

Filter is client-side `useState`; data is pre-loaded for all campaigns.

## Key Metrics

| Metric | Formula | Helper |
|---|---|---|
| Completion % | `live / total` | `calculateOverallStats()` |
| Pending creative work | non-live items | `calculatePendingByRegion()` |
| Go-live trend | history events per day | `calculateTrendData()` |
| Region × Tactic matrix | completion % per cell | `calculateMatrix()` |

## Data Flow

See [flows/dashboard-flow.md](../flows/dashboard-flow.md)

## Business Rules

- `approval_pending` is NOT counted as completed
- `approval_pending` IS counted as pending creative work
- Region parent rolled up from campaign type template
- All Social variants aggregated under "Social" tactic name

## Not Included

- Pacing data (separate module)
- Archived/locked campaigns (only `active` campaigns loaded)

## Legacy Doc

Older uppercase doc: [DASHBOARD.md](../DASHBOARD.md)
