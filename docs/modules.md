# Modules

Per-module reference for all Work Tracker features. For deep dives, see the linked module docs.

---

## Authentication

| Aspect | Detail |
|---|---|
| **Route** | `/login` |
| **Provider** | Supabase Auth (email/password) |
| **Profile** | `profiles` table — role assigned manually at provisioning |
| **Session** | Cookie-based via `@supabase/ssr` |
| **Proxy** | `proxy.ts` refreshes session, redirects unauthenticated users |
| **Remember me** | Session-only cookies when unchecked (`lib/auth/remember-me.ts`) |

**Key files:** `lib/auth.ts`, `components/login-form.tsx`, `components/logout-button.tsx`, `app/auth/signout/route.ts`

---

## Dashboard

| Aspect | Detail |
|---|---|
| **Route** | `/dashboard` (default landing after login) |
| **Purpose** | Real-time KPI aggregation across all active campaigns |
| **Access** | All authenticated users |

### Data loading (server)

Three-round parallel fetch in `app/(protected)/dashboard/page.tsx`:

1. Active campaigns + campaign types
2. Structures for those campaigns
3. Tracker items + history events

Flattened into `DashItem[]` and `TrendCount[]`, passed to client.

### UI layout (3×2 grid)

| Card | Helper | Metric |
|---|---|---|
| Overall Progress | `calculateOverallStats()` | live/total donut + embedded KPI row |
| Tactic Overview | `calculateTacticStats()` | Per-tactic completion donuts |
| Region Overview | `calculateRegionStats()` | Per-parent-region completion |
| Daily Go-Live Trend | `calculateTrendData()` | Line chart from history |
| Pending Work by Region | `calculatePendingByRegion()` | Non-live items by region |
| Region × Tactic Matrix | `calculateMatrix()` | Completion % grid |

### Scope filter

Client-side `useState` filter: All campaigns or specific campaign type.

**Key files:** `lib/dashboard-stats.ts`, `components/dashboard-client.tsx`, `components/dashboard-charts.tsx`

**Not included:** Pacing data (separate module).

---

## Work Tracker

| Aspect | Detail |
|---|---|
| **Routes** | `/tracker` (auto-resolve), `/campaigns/[id]` |
| **Purpose** | Team updates ad execution status via drag-and-drop Kanban |
| **Access** | All authenticated users (status updates); admin for structure changes |

See [tracker.md](./tracker.md) for full workflow.

**Key files:** `components/tracker-workspace.tsx`, `components/tracker-board.tsx`, `lib/tracker.ts`

---

## Campaign Builder

| Aspect | Detail |
|---|---|
| **Routes** | `/campaign-builder`, `/campaign-builder/[id]`, `/campaign-types/[id]` |
| **Purpose** | Configure campaign type templates and generate campaign structures |
| **Access** | Admin only |

See [campaign-builder.md](./campaign-builder.md) for full details.

**Key files:** `components/campaign-type-builder.tsx`, `campaigns/actions.ts`, `campaign-types/actions.ts`

---

## Campaign Timeline

| Aspect | Detail |
|---|---|
| **Route** | `/timeline` |
| **Purpose** | Auto-generate formatted in-market status reports |
| **Access** | Admin (generation); all users can view if exposed |

See [timeline.md](./timeline.md) for grouping and formatting rules.

**Key files:** `components/timeline-workspace.tsx`, `lib/timeline.ts`, `timeline/actions.ts`

---

## Campaign Pacing

| Aspect | Detail |
|---|---|
| **Routes** | `/pacing` → `/pacing/ittt-july` |
| **Purpose** | Monitor budget pacing from Google Sheets |
| **Access** | All users view; admin syncs |

See [pacing.md](./pacing.md) for sync and calculation details.

**Key files:** `components/pacing/pacing-overview-client.tsx`, `lib/pacing/*`, `lib/pacing-sync/*`

---

## Google Sheets Sync

| Aspect | Detail |
|---|---|
| **Trigger** | Admin "Sync" button in Pacing UI, or CLI validation script |
| **Target** | ITTT July pacing workbook |
| **Flow** | Validate → enable live sync → manual sync |

Not a standalone module — integrated into Pacing. See [pacing.md](./pacing.md).

---

## Home & Global Libraries

| Aspect | Detail |
|---|---|
| **Route** | `/` (protected home — campaigns list) |
| **Purpose** | Campaign list, language library, nameplate library |
| **Access** | Admin for CRUD; team read-only |

The root `/` redirects to `/dashboard` via proxy. The protected home page at `app/(protected)/page.tsx` still serves campaign and library management.

**Libraries managed:**
- `languages` — via `components/language-list.tsx`, `add-language-dialog.tsx`
- `nameplates` — via `components/nameplates-manager.tsx`, `add-nameplate-dialog.tsx`
- `campaigns` — via `components/campaign-list.tsx`, `create-campaign-modal.tsx`

---

## Admin Operations

Admin-only server actions (all call `requireAdmin()`):

| Operation | Action file |
|---|---|
| Generate campaign structures | `campaigns/actions.ts` |
| Save campaign type template | `campaign-types/actions.ts` |
| Delete campaign / nameplate | `campaigns/actions.ts` |
| Sync pacing data | `pacing/actions.ts` |
| Validate Google Sheet | `pacing/actions.ts` |
| Generate timeline | `timeline/actions.ts` |

---

## Module Dependency Map

```mermaid
flowchart LR
    CT[Campaign Types] --> CB[Campaign Builder]
    CB --> CS[campaign_structures]
    CS --> WT[Work Tracker]
    WT --> TH[campaign_tracker_history]
    TH --> TL[Timeline]
    CS --> WT
    WT --> DB[Dashboard]
    GS[Google Sheets] --> PA[Pacing]
    PA -.->|not yet| DB
```

---

## Sidebar Navigation

Defined in `components/app-sidebar.tsx`:

| Label | Href | Match pattern |
|---|---|---|
| Dashboard | `/dashboard` | `/dashboard` |
| Tracker | `/tracker` | `/tracker`, `/campaigns/` |
| Campaign Builder | `/campaign-builder` | `/campaign-builder`, `/campaign-types` |
| Campaign Timeline | `/timeline` | `/timeline` |
| Campaign Pacing | `/pacing` | `/pacing` |

Brand: "Work Tracker" with `ChartLine` icon in Toyota red (`--primary`).
