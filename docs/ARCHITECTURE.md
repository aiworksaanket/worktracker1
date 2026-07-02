# Architecture

## System Overview

WorkTracker is a Next.js 16 App Router application backed by Supabase (PostgreSQL). It follows a server-first pattern: data is fetched in Server Components and Server Actions, with Client Components handling only interactivity.

---

## High-Level Data Flow

```
Campaign Type (admin template)
       │
       │  Admin configures regions, tactics,
       │  nameplates, languages, variants
       ▼
Campaign (admin creates instance)
       │
       │  Admin clicks "Generate Structure"
       ▼
Campaign Structures  ←────────────────────────────────────────────────┐
       │                                                               │
       │  Auto-generates tracker items (nameplate × language)          │
       ▼                                                               │
Campaign Tracker Items  ←── Team updates status (drag-and-drop)        │
       │                                                               │
       │  Postgres trigger fires on every status change                │
       ▼                                                               │
Campaign Tracker History (append-only event log)                       │
       │                                                               │
       ├──► Timeline: reads history, generates in-market report        │
       │                                                               │
       └──► Dashboard: aggregates tracker items for KPIs               │
                                                                       │
lib/templates.ts resolvesCampaignTypeTemplate ─────────────────────────┘
```

---

## Module Architecture

### 1. Campaign Type Template System

**Purpose**: Define the structure of a campaign before any campaign is created.

**Files**:
- `app/(protected)/campaign-types/[id]/page.tsx` — server loader
- `app/(protected)/campaign-types/actions.ts` — `saveCampaignTypeTemplate()`
- `components/campaign-type-builder.tsx` — UI component (also used in Campaign Builder mode)
- `lib/campaign-templates.ts` — in-code fallback templates
- `lib/templates.ts` — DB-first template resolver

**Tables**:
```
campaign_types
  └── campaign_type_regions
        ├── campaign_type_region_languages
        └── campaign_type_region_tactic_nameplates  (includes variant column)
```

**Flow**:
1. Admin navigates to `/campaign-types/[id]`
2. Page loads regions, languages, tactics, nameplates from DB
3. `CampaignTypeBuilder` renders the editor
4. Admin configures per-region: selected languages + nameplates per tactic+variant
5. Save → `saveCampaignTypeTemplate()` upserts all rows

---

### 2. Campaign Builder

**Purpose**: Configure and generate the structure for a specific campaign.

**Files**:
- `app/(protected)/campaign-builder/page.tsx` — hub listing all campaigns grouped by type
- `app/(protected)/campaign-builder/[campaignId]/page.tsx` — per-campaign editor loader
- `components/campaign-type-builder.tsx` — same component, "campaign mode"
- `app/(protected)/campaigns/actions.ts` — `generateCampaignStructures()`

**Flow**:
1. Admin navigates to `/campaign-builder/[campaignId]`
2. Page resolves the campaign's type → fetches template (DB-first, then fallback)
3. `CampaignTypeBuilder` loads with pre-populated template defaults
4. Admin adjusts nameplates/languages for this specific campaign
5. Generate → `generateCampaignStructures()` upserts structures + tracker items

**Key: Tactic Enablement Rule**
A tactic is **Enabled** if it has ≥1 nameplate in any region+variant combination.
A tactic is **Disabled** if all its nameplate sets are empty.
Disabled tactics are excluded from generation automatically — no manual toggle required.

---

### 3. Work Tracker

**Purpose**: Team members update ad statuses from Pending → Live.

**Files**:
- `app/(protected)/campaigns/[id]/page.tsx` — server loader
- `components/tracker-workspace.tsx` — drag-and-drop UI

**Flow**:
1. Page fetches: campaign, structures, tracker items, nameplates, languages
2. `TrackerWorkspace` renders with region sidebar + tactic tabs
3. User selects region → selects tactic → drag items between columns
4. Batch-save updates `campaign_tracker_items.status` in Supabase
5. Postgres trigger fires → writes to `campaign_tracker_history`

**Variant behaviour in Tracker**:
- Tactic tabs are deduplicated by `tacticId` (Social variants all appear under "Social")
- Filtered items union all variant structures for a given (region, tactic)

---

### 4. Campaign Timeline

**Purpose**: Auto-generate an in-market status report from the event log.

**Files**:
- `app/(protected)/timeline/page.tsx` — UI + filter controls
- `app/(protected)/timeline/actions.ts` — `generateTimeline()` (read-only)
- `lib/timeline.ts` — `buildTimelineReport()`, grouping logic
- `lib/timeline-validation.ts` — validation engine
- `lib/timeline-export.ts` — export helpers
- `components/timeline-workspace.tsx` — full UI including preview, edit, copy, export

**Flow**:
1. Admin selects campaign type + optional specific campaign + date range
2. `generateTimeline()` fetches history rows, resolves structure info, builds events
3. `buildTimelineReport()` groups events by tactic → region → nameplate → language
4. Report is displayed with Oxford-comma formatting and "Fully Live by X" / "onwards" logic
5. Admin can edit the report in-UI, copy to clipboard, or export

**Important**: Timeline is **read-only**. It never mutates any table.

---

### 5. Dashboard

**Purpose**: Real-time KPI aggregation across all active campaigns.

**Files**:
- `app/(protected)/dashboard/page.tsx` — server: 3-round parallel fetch
- `lib/dashboard-stats.ts` — pure aggregation helpers
- `components/dashboard-client.tsx` — 3×2 grid UI with charts
- `components/dashboard-charts.tsx` — `DonutChart`, `DonutLegend`, `LineChart`

**Flow**:
1. Server fetches: active campaigns → structures → tracker items + history (3 parallel rounds)
2. Items are flattened into `DashItem[]` (type, regionParent, tactic, status)
3. Client receives the flat list + `TrendCount[]` for the trend chart
4. Client filters by scope (All / specific campaign type) and calls pure stat helpers
5. All 6 dashboard cards are computed in `useMemo` on the client

---

## Routing Structure

```
app/
├── (protected)/
│   ├── layout.tsx              Auth gate + TopNav
│   ├── page.tsx                / → Home (campaigns + libraries)
│   │
│   ├── dashboard/
│   │   └── page.tsx            /dashboard
│   │
│   ├── campaign-builder/
│   │   ├── page.tsx            /campaign-builder (hub)
│   │   └── [campaignId]/
│   │       └── page.tsx        /campaign-builder/[id]
│   │
│   ├── campaign-types/
│   │   ├── page.tsx            /campaign-types (redirect/list)
│   │   ├── actions.ts          saveCampaignTypeTemplate, create/rename/delete
│   │   └── [id]/
│   │       └── page.tsx        /campaign-types/[id]
│   │
│   ├── campaigns/
│   │   ├── actions.ts          generateCampaignStructures, quickCreate*
│   │   └── [id]/
│   │       ├── page.tsx        /campaigns/[id] → Work Tracker
│   │       ├── builder/        Structure Builder V2 (legacy path)
│   │       ├── structure/      Classic structure view
│   │       ├── tracker/        Classic tracker view
│   │       └── regions/        Region management
│   │
│   └── timeline/
│       ├── page.tsx            /timeline
│       └── actions.ts          generateTimeline
│
├── auth/                       Auth callback
└── login/                      Login page
```

---

## Authentication Architecture

```
Supabase Auth
    │
    ▼
profiles table  (id FK → auth.users.id, role: admin|team)
    │
    ▼
lib/auth.ts
  ├── getSessionProfile()   cached per-request, returns {userId, profile}
  ├── requireUser()         throws if not signed in
  ├── requireAdmin()        throws if not admin
  └── isAdmin()             boolean for UI gating
    │
    ▼
Every Server Action calls requireAdmin() or requireUser()
Every sensitive Server Component checks isAdmin()
```

**Security model**: UI-level role gating is UX convenience only. The server always re-verifies.

---

## State Management

WorkTracker intentionally minimizes client state:

| Data | How managed |
|---|---|
| Campaign structures, tracker items | Server Components fetch, passed as props |
| Tracker item status changes | Local React state, batch-saved on demand |
| Campaign Type Builder selections | Local React state in `CampaignTypeBuilder` |
| Timeline report (after generation) | Local React state in `TimelineWorkspace` |
| Dashboard scope filter | Local `useState` in `DashboardClient` |
| Auth / session | Supabase SSR client (no Zustand) |

Zustand is a listed dependency but is not currently used for primary state. It is available for future complex shared state needs.

---

## Server Actions Pattern

All mutations use Next.js Server Actions (`"use server"` files):

```typescript
// Pattern used throughout
export async function someAction(input: SomeInput): Promise<Result> {
  await requireAdmin();                    // Always re-verify auth
  const supabase = await createClient();  // Create server-side Supabase client
  // ... perform mutations
  revalidatePath("/some-path");           // Invalidate cache
  return { ok: true };
}
```

Server Action files are co-located with their route segments:
- `app/(protected)/campaigns/actions.ts`
- `app/(protected)/campaign-types/actions.ts`
- `app/(protected)/timeline/actions.ts`

---

## Database Connection

Two Supabase client factories in `lib/supabase/`:
- `server.ts` — async, reads cookies from Next.js request context (RSC + Server Actions)
- `client.ts` — synchronous, for Client Components (if needed)

All Server Components and Server Actions use `await createClient()` from `lib/supabase/server.ts`.

---

## Parallel Data Fetching

Server Components use `Promise.all()` to fetch data in parallel:

```typescript
const [
  { data: campaign },
  { data: structures },
  { data: trackerItems },
] = await Promise.all([
  supabase.from("campaigns").select(...)...,
  supabase.from("campaign_structures").select(...)...,
  supabase.from("campaign_tracker_items").select(...)...,
]);
```

This pattern is used in every page loader for performance.
