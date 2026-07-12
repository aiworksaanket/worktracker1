# Dashboard Data Flow

See also: [modules/dashboard.md](../modules/dashboard.md)

## Server Load (3-Round Parallel Fetch)

```mermaid
flowchart TD
    A[dashboard/page.tsx] --> B[Round 1: Active campaigns + campaign types]
    B --> C[Round 2: Structures for those campaigns]
    C --> D[Round 3: Tracker items + history events]
    D --> E[Flatten to DashItem array]
    E --> F[Pre-aggregate TrendCount for go-live chart]
    F --> G[Pass to DashboardClient as props]
```

## Client Aggregation

```mermaid
flowchart TD
    A[DashboardClient receives DashItem array] --> B[User selects scope filter]
    B --> C{Scope?}
    C -->|OVERALL| D[All items]
    C -->|Campaign type| E[Filter by type name]
    D --> F[useMemo: run lib/dashboard-stats helpers]
    E --> F
    F --> G[calculateOverallStats → Overall Progress card]
    F --> H[calculateTacticStats → Tactic Overview]
    F --> I[calculateRegionStats → Region Overview]
    F --> J[calculateTrendData → Daily Go-Live Trend]
    F --> K[calculatePendingByRegion → Pending Work]
    F --> L[calculateMatrix → Region × Tactic Matrix]
```

## DashItem Shape

```typescript
type DashItem = {
  type: string;          // campaign_type name
  regionParent: string;  // rolled-up parent region
  tactic: string;        // tactic name
  status: ItemStatus;    // "live" | "pending" | "approval"
};
```

## Status Normalization

```mermaid
flowchart LR
    A[DB: live] --> B[Dashboard: live → completed]
    C[DB: pending] --> D[Dashboard: pending → creative work]
    E[DB: approval_pending] --> F[Dashboard: approval → creative work]
```

## Completion vs Pending

| Metric | Includes |
|---|---|
| Completion % (donuts, matrix) | `live` only |
| Pending Creative Work | `pending` + `approval_pending` |
| Go-Live Trend | History events with `new_status = live` |

## Key Files

| Step | File |
|---|---|
| Page loader | `app/(protected)/dashboard/page.tsx` |
| Aggregation | `lib/dashboard-stats.ts` |
| UI | `components/dashboard-client.tsx` |
| Charts | `components/dashboard-charts.tsx` |

## Note

Dashboard does **not** include pacing data. Pacing is a separate module with its own data source (Google Sheets → Supabase).
