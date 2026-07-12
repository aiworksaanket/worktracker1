# Architecture

Work Tracker is a **server-first** Next.js 16 App Router application backed by Supabase PostgreSQL. Data is fetched in Server Components and Server Actions; Client Components handle interactivity only.

---

## System Overview

```mermaid
flowchart TB
    subgraph client [Browser]
        CC[Client Components]
    end
    subgraph nextjs [Next.js Server]
        RSC[Server Components]
        SA[Server Actions]
        Proxy[proxy.ts — session refresh]
    end
    subgraph external [External Services]
        SB[(Supabase PostgreSQL + Auth)]
        GS[Google Sheets API]
    end
    CC -->|invoke| SA
    RSC -->|read| SB
    SA -->|read/write| SB
    SA -->|fetch| GS
    Proxy -->|refresh cookies| SB
```

---

## Routing

All authenticated routes live under `app/(protected)/` with a shared layout that gates auth and renders `AppSidebar`.

| URL | File | Purpose |
|---|---|---|
| `/` | redirects via `proxy.ts` | → `/dashboard` |
| `/login` | `app/login/page.tsx` | Email/password login |
| `/dashboard` | `app/(protected)/dashboard/page.tsx` | KPI dashboard |
| `/tracker` | `app/(protected)/tracker/page.tsx` | Resolves latest campaign → tracker |
| `/campaigns/[id]` | `app/(protected)/campaigns/[id]/(tracker)/page.tsx` | Work Tracker Kanban |
| `/campaign-builder` | `app/(protected)/campaign-builder/page.tsx` | Campaign hub by type |
| `/campaign-builder/[id]` | `app/(protected)/campaign-builder/[campaignId]/page.tsx` | Per-campaign structure editor |
| `/campaign-types/[id]` | `app/(protected)/campaign-types/[id]/page.tsx` | Campaign type template editor |
| `/timeline` | `app/(protected)/timeline/page.tsx` | Timeline generator |
| `/pacing` | `app/(protected)/pacing/page.tsx` | Redirects → `/pacing/ittt-july` |
| `/pacing/ittt-july` | `app/(protected)/pacing/ittt-july/page.tsx` | ITTT July pacing overview |
| `/pacing/[viewSlug]/[tacticSlug]` | `app/(protected)/pacing/[viewSlug]/[tacticSlug]/page.tsx` | Tactic detail (future) |

Legacy routes still exist under `/campaigns/[id]/builder`, `/structure`, `/tracker`, `/regions/` but the primary flows use Campaign Builder and `/campaigns/[id]`.

### Route tree

```
app/
├── layout.tsx                          Root layout (fonts, globals)
├── login/page.tsx                      Public login
├── auth/signout/route.ts               Sign-out handler
└── (protected)/
    ├── layout.tsx                      Auth gate + AppSidebar + PageTransition
    ├── page.tsx                        Home (campaigns + libraries)
    ├── dashboard/page.tsx
    ├── tracker/page.tsx
    ├── timeline/
    │   ├── page.tsx
    │   └── actions.ts                  generateTimeline()
    ├── campaign-builder/
    │   ├── layout.tsx
    │   ├── page.tsx
    │   └── [campaignId]/page.tsx
    ├── campaign-types/
    │   ├── page.tsx
    │   ├── actions.ts                  saveCampaignTypeTemplate()
    │   └── [id]/page.tsx
    ├── campaigns/
    │   ├── actions.ts                  generateCampaignStructures(), CRUD
    │   └── [id]/(tracker)/page.tsx
    └── pacing/
        ├── page.tsx                    redirect
        ├── actions.ts                  sync, validate, load overview
        └── ittt-july/page.tsx
```

---

## Authentication

```mermaid
sequenceDiagram
    participant Browser
    participant Proxy as proxy.ts
    participant Layout as Protected Layout
    participant Auth as lib/auth.ts
    participant SB as Supabase Auth

    Browser->>Proxy: Request /dashboard
    Proxy->>SB: getUser() + refresh cookies
    alt No user
        Proxy->>Browser: Redirect /login
    else Authenticated
        Proxy->>Layout: Continue
        Layout->>Auth: getSessionProfile()
        Auth->>SB: getUser() + profiles query
        Layout->>Browser: Render with sidebar
    end
```

**Files:**
- `proxy.ts` — Next.js 16 proxy layer (formerly middleware); calls `updateSession()` from `lib/supabase/proxy.ts`
- `lib/auth.ts` — `getSessionProfile()`, `requireUser()`, `requireAdmin()`, `isAdmin()`
- `lib/auth/remember-me.ts` — session-only cookie option for "remember me" toggle

**Roles** (`profiles.role`):
- `admin` — full access: builder, generation, sync, template editing
- `team` — tracker status updates, read-only elsewhere

**Security model:** UI role gating is UX convenience. Every Server Action re-verifies via `requireAdmin()` or `requireUser()`. Server Actions are reachable via direct POST — never trust client-sent role data.

---

## Server Actions

All mutations use `"use server"` files co-located with routes:

| File | Key actions |
|---|---|
| `campaigns/actions.ts` | `generateCampaignStructures()`, `deleteCampaign()`, `quickCreateNameplate()`, `quickCreateLanguage()` |
| `campaign-types/actions.ts` | `saveCampaignTypeTemplate()`, create/rename/delete campaign types |
| `timeline/actions.ts` | `generateTimeline()` (read-only) |
| `pacing/actions.ts` | `getPacingOverview()`, `syncPacingView()`, `validatePacingConnection()` |

**Pattern:**

```typescript
export async function someAction(input: Input): Promise<Result> {
  await requireAdmin();                    // Always first
  const supabase = await createClient();
  // ... perform work
  revalidatePath("/relevant-path");
  return { ok: true };
}
```

Pacing actions use `unstable_noStore()` to prevent stale cached data.

---

## Supabase Access

Two client factories in `lib/supabase/`:

| File | Usage |
|---|---|
| `server.ts` | `await createClient()` — Server Components + Server Actions (reads cookies) |
| `client.ts` | Synchronous — Client Components (rare) |
| `env.ts` | `getSupabaseEnv()` — URL + anon key |
| `proxy.ts` | Session refresh in proxy layer |

Env vars: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`

---

## Google Sheets Integration

Pacing sync uses a Google Cloud **service account** with Sheets API access.

**Files:**
- `lib/pacing-sync/google-auth.ts` — `getGoogleSheetsClient()`
- `lib/pacing-sync/config.ts` — column aliases, env var helpers
- `lib/pacing-sync/fetch-rows.ts` — read worksheet rows
- `lib/pacing-sync/run-sync.ts` — upsert to Supabase + recompute rollups
- `lib/pacing-sync/validate-connection.ts` — read-only validation

**Credential priority:**
1. `GOOGLE_SERVICE_ACCOUNT_JSON` — inline JSON (Vercel)
2. `GOOGLE_APPLICATION_CREDENTIALS` — file path (local: `secrets/google-service-account.json`)

See [deployment.md](./deployment.md) and [pacing.md](./pacing.md).

---

## State Management

Work Tracker intentionally minimizes client state:

| Data | Management |
|---|---|
| Campaign structures, tracker items | Server Components fetch → props |
| Tracker status changes | Local React state → batch save |
| CampaignTypeBuilder selections | Local state in `campaign-type-builder.tsx` |
| Timeline report | Local state in `timeline-workspace.tsx` after generation |
| Dashboard scope filter | `useState` in `dashboard-client.tsx` |
| Pacing sync/validate | `useTransition` in `pacing-overview-client.tsx` |
| Auth session | Supabase SSR cookies |

Zustand is listed in `package.json` but is not used for primary state.

---

## Component Hierarchy

```mermaid
flowchart TD
    PL["(protected)/layout.tsx"]
    SB[AppSidebar]
    PT[PageTransition]

    PL --> SB
    PL --> PT

    PT --> DC[DashboardClient]
    PT --> TW[TrackerWorkspace]
    PT --> CTB[CampaignTypeBuilder]
    PT --> TLW[TimelineWorkspace]
    PT --> POC[PacingOverviewClient]

    POC --> PKR[PacingKpiRow]
    POC --> PTC[PacingTacticCard]
    PTC --> PB[PacingBar]

    TW --> TB[TrackerBoard]
    TW --> TH[TrackerHeader]
    TB --> TNC[TrackerNameplateCard]

    DC --> DCH[DashboardCharts]
```

### Key components

| Component | File | Role |
|---|---|---|
| `AppSidebar` | `components/app-sidebar.tsx` | Navigation: Dashboard, Tracker, Builder, Timeline, Pacing |
| `TrackerWorkspace` | `components/tracker-workspace.tsx` | Region sidebar + tactic tabs + Kanban |
| `CampaignTypeBuilder` | `components/campaign-type-builder.tsx` | Template + campaign structure editor |
| `TimelineWorkspace` | `components/timeline-workspace.tsx` | Filter, generate, edit, copy, export |
| `DashboardClient` | `components/dashboard-client.tsx` | 3×2 KPI grid with scope filter |
| `PacingOverviewClient` | `components/pacing/pacing-overview-client.tsx` | KPI row + 2×2 tactic cards + admin sync |

---

## Data Flow by Module

### Campaign Builder → Tracker

```mermaid
flowchart LR
    A[saveCampaignTypeTemplate] --> B[campaign_type_* tables]
    C[generateCampaignStructures] --> D[campaign_structures]
    C --> E[campaign_structure_languages]
    C --> F[campaign_structure_nameplates]
    C --> G[campaign_tracker_items]
    H[Tracker drag-and-drop] --> I[status update]
    I --> J[log_tracker_status_change trigger]
    J --> K[campaign_tracker_history]
```

### Timeline (read-only)

```
campaign_tracker_history
  → generateTimeline() joins structures, nameplates, languages
  → buildTimelineReport() groups by tactic → region → nameplate
  → TimelineWorkspace displays editable in-memory report
```

### Dashboard

```
Server: 3-round parallel fetch (campaigns → structures → items + history)
  → flatten to DashItem[]
  → DashboardClient filters by scope
  → lib/dashboard-stats.ts pure helpers compute each card
```

### Pacing

```
Google Sheets
  → fetchAllTacticSheetRows()
  → classifyRowForPacingView() filters by worksheet pattern + region
  → enrichCampaignRow() calculates pacing %
  → upsert pacing_campaign_rows
  → recompute pacing_region_rollups
  → loadPacingOverview() → PacingOverviewClient
```

---

## Parallel Data Fetching

Every page loader uses `Promise.all()` for independent queries:

```typescript
const [campaign, structures, trackerItems, tactics] = await Promise.all([
  supabase.from("campaigns").select(...),
  supabase.from("campaign_structures").select(...),
  supabase.from("campaign_tracker_items").select(...),
  supabase.from("tactics").select(...),
]);
```

The dashboard page uses a 3-round parallel strategy documented in [modules.md](./modules.md).

---

## Error Handling

- Server actions return discriminated unions: `{ ok: true, ... } | { ok: false, error: string }`
- `AuthorizationError` from `lib/auth.ts` is caught and converted to user-facing messages
- Pacing sync collects warnings per-row without aborting the entire run
- Google Sheets validation returns a structured report with per-worksheet column mapping

---

## Key lib/ Modules

| Module | Files | Purpose |
|---|---|---|
| Auth | `lib/auth.ts` | Session + role checks |
| Variants | `lib/variants.ts` | Social variant constants + key helpers |
| Templates | `lib/templates.ts`, `lib/campaign-templates.ts` | DB-first template resolution |
| Tracker | `lib/tracker.ts` | Resolve latest tracker campaign |
| Timeline | `lib/timeline.ts`, `lib/timeline-validation.ts`, `lib/timeline-export.ts` | Report model + validation |
| Dashboard | `lib/dashboard-stats.ts` | Pure aggregation helpers |
| Pacing | `lib/pacing/*` | Calculations, rollups, status, constants |
| Pacing Sync | `lib/pacing-sync/*` | Google Sheets fetch, sync, validation |
| Structure sync | `lib/sync-campaign-structure.ts` | Per-structure language/nameplate/item sync |
| Cleanup | `lib/region-structure-cleanup.ts` | Prune obsolete structures after generation |
