# Work Tracker — Project Brain

> **Start here.** This is the permanent knowledge base for Work Tracker. Any developer, IDE, or AI assistant should read this document first before making changes.

---

## Project Vision

**Work Tracker** is an internal campaign operations platform for Toyota Canada's digital advertising team. It replaces manual spreadsheets for tracking which ads are live, pending, or awaiting approval across regions, tactics, nameplates, and languages.

| Aspect | Detail |
|---|---|
| **What it is** | A Next.js web app backed by Supabase, with modules for campaign structure building, execution tracking, timeline reporting, dashboard analytics, and budget pacing |
| **Why it exists** | Toyota Canada runs large multi-dimensional campaigns; spreadsheet tracking is error-prone and slow |
| **Target users** | Toyota Canada marketing operations staff — `admin` (full access) and `team` (tracker updates) roles |
| **Long-term goal** | End-to-end campaign operations: template → structure → tracker → timeline → pacing → dashboard, with automation and integrations |

There is no public-facing component. All routes require authentication.

---

## Tech Stack

| Layer | Technology | Version / Notes |
|---|---|---|
| Framework | Next.js (App Router) | 16.2.9 |
| UI | React | 19.2.4 |
| Language | TypeScript | 5.x |
| Styling | Tailwind CSS | 4.x, shadcn/ui components |
| Database | Supabase (PostgreSQL) | Auth + Postgres + RLS (partial) |
| Sheets sync | Google Sheets API | `googleapis` + service account |
| Drag-and-drop | @dnd-kit | Tracker Kanban |
| Icons | lucide-react | Sidebar + UI |
| Deployment | Vercel (typical) | Env vars for Supabase + Google credentials |

---

## Folder Structure

```
worktracker/
├── app/                    # Next.js App Router — pages, layouts, server actions
│   ├── (protected)/        # Auth-gated routes (dashboard, tracker, builder, etc.)
│   ├── login/              # Login page
│   └── auth/               # Auth callbacks (signout)
├── components/             # React components (UI + module workspaces)
│   ├── pacing/             # Pacing module UI
│   └── ui/                 # shadcn primitives (button, card, dialog, etc.)
├── lib/                    # Business logic, data access, pure helpers
│   ├── pacing/             # Pacing calculations, rollups, status
│   ├── pacing-sync/        # Google Sheets fetch, sync, validation
│   ├── supabase/           # Supabase client factories + proxy
│   └── auth.ts             # requireAdmin(), requireUser(), getSessionProfile()
├── supabase/
│   └── schema.sql          # Canonical DB schema — applied manually
├── types/
│   └── database.ts         # Domain types + Supabase Database type
├── scripts/                # CLI utilities (e.g. pacing validation)
├── secrets/                # Local-only credentials (gitignored)
└── docs/                   # This knowledge base
    ├── brain.md            # ← You are here
    ├── architecture.md
    ├── database.md
    ├── business-rules.md
    ├── modules.md
    └── …
```

### What belongs where

| Folder | Purpose |
|---|---|
| `app/` | Route segments, page loaders (Server Components), co-located `"use server"` action files |
| `components/` | Client and shared UI. Module workspaces (`tracker-workspace.tsx`, `timeline-workspace.tsx`) live here |
| `lib/` | Pure business logic, aggregation, sync, auth. No React in most files |
| `types/` | Shared TypeScript types mirroring DB shapes |
| `supabase/` | Schema only — never auto-migrated |
| `docs/` | Permanent documentation — must evolve with the code |

---

## Core Modules

| Module | Route | Status | Deep dive |
|---|---|---|---|
| Authentication | `/login` | ✅ Complete | [architecture.md](./architecture.md) |
| Dashboard | `/dashboard` | ✅ Complete | [modules.md](./modules.md) |
| Work Tracker | `/campaigns/[id]`, `/tracker` | ✅ Complete | [tracker.md](./tracker.md) |
| Campaign Builder | `/campaign-builder`, `/campaign-types/[id]` | ✅ Complete | [campaign-builder.md](./campaign-builder.md) |
| Campaign Timeline | `/timeline` | ✅ Complete | [timeline.md](./timeline.md) |
| Campaign Pacing | `/pacing/ittt-july` | ✅ Phase 1 | [pacing.md](./pacing.md) |
| Google Sheets Sync | Admin actions in Pacing UI | ✅ ITTT July | [pacing.md](./pacing.md) |
| Home / Libraries | `/` (redirects to dashboard) | ✅ Complete | [modules.md](./modules.md) |

---

## Data Flow

```mermaid
flowchart TD
    A[Campaign Type Template] --> B[Campaign Builder]
    B --> C[generateCampaignStructures]
    C --> D[campaign_structures]
    C --> E[campaign_tracker_items]
    E --> F[Team updates status via Tracker]
    F --> G[campaign_tracker_history via trigger]
    G --> H[Timeline Report]
    E --> I[Dashboard KPIs]
    J[Google Sheets] --> K[Pacing Sync]
    K --> L[pacing_campaign_rows]
    L --> M[Pacing UI]
```

**Campaign operations path:**
1. Admin configures a **Campaign Type** template (regions, languages, nameplates per tactic/variant)
2. Admin creates a **Campaign** and configures structure in Campaign Builder
3. **Generate / Update** reconciles structures + tracker items — adds new, deletes removed (with confirmation dialog)
4. Team drags items **Pending → Live** (Social: via Approval Pending)
5. Postgres trigger writes **history** on every status change
6. **Timeline** reads history → formatted in-market report
7. **Dashboard** aggregates tracker items → KPIs and charts

**Pacing path (separate from tracker):**
1. Google Sheets workbook holds live budget/spend data
2. Admin validates connection, then syncs to Supabase
3. Importer classifies rows by view, tactic, region
4. Pacing engine calculates % and rollups
5. Pacing UI displays KPI cards + tactic cards with horizontal progress bars

---

## Database Overview

The canonical schema is `supabase/schema.sql`. It is **never auto-migrated** — changes are appended as idempotent SQL and applied manually in the Supabase SQL Editor.

See [database.md](./database.md) for full table reference.

### Table categories

| Category | Tables |
|---|---|
| Auth | `profiles` |
| Global libraries | `tactics`, `regions`, `languages`, `nameplates` |
| Campaigns | `campaigns` |
| Templates | `campaign_types`, `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` |
| Generated structures | `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates` |
| Runtime tracker | `campaign_tracker_items`, `campaign_tracker_history` |
| Pacing | `pacing_views`, `pacing_campaign_rows`, `pacing_region_rollups`, `pacing_sync_runs` |

### Key relationships

- `campaigns.campaign_type` is **text** (not FK) — matched to `campaign_types.name` at query time
- `campaign_structures.region_name` is **text** (not FK to `regions`)
- `campaign_tracker_items` scoped by `campaign_structure_id` (unique on structure + nameplate + language)
- `campaign_tracker_history` written **only** by Postgres trigger — never from app code
- Pacing is view-scoped: `pacing_views` → `pacing_campaign_rows` → `pacing_region_rollups`

---

## Business Rules

All business rules are documented in [business-rules.md](./business-rules.md). Critical invariants:

- **Progress** = `live / total` — `approval_pending` is NOT counted as done
- **Social** is the only tactic with `approval_pending` and variant sub-types
- **Timeline** is read-only — never mutates DB
- **Tracker history** is immutable — trigger-only writes
- **Pacing thresholds**: Under < 90%, On 90–100%, Over > 100%
- **Pacing math**: weighted `SUM(spent) / SUM(expected) × 100` — never average campaign percentages

---

## Coding Standards

| Convention | Rule |
|---|---|
| **Naming** | PascalCase components, camelCase functions, snake_case DB columns |
| **Server Actions** | Co-located in `app/(protected)/*/actions.ts`, always call `requireAdmin()` or `requireUser()` first |
| **Supabase access** | `await createClient()` from `lib/supabase/server.ts` in RSC and actions |
| **Auth** | `getSessionProfile()` cached per-request via React `cache()` |
| **Type safety** | All domain types in `types/database.ts`; run `npx tsc --noEmit` after changes |
| **Data fetching** | Parallel `Promise.all()` in Server Components — never sequential for independent queries |
| **Client state** | Minimize — only for UI interactions (tabs, drag-and-drop, filters) |
| **Reusable logic** | Check `lib/` before duplicating — especially `variants.ts`, `dashboard-stats.ts`, `timeline.ts` |
| **Error handling** | Server actions return `{ ok: true } | { ok: false, error: string }` pattern |
| **Schema changes** | Append to `supabase/schema.sql`, idempotent, manual apply |

---

## Design Principles

Work Tracker uses a **Red / Black / Grey** design language defined in `app/globals.css`:

| Token | Value | Usage |
|---|---|---|
| `--primary` | `#8b0000` (Toyota red) | Brand accent, sidebar icon, hover states |
| `--foreground` | `#191c1e` | Body text, headings |
| `--background` | `#f7f9fb` | Page background |
| `--card` | `#ffffff` | Card surfaces |
| `--muted` | `#eceef0` | Progress bar tracks, subtle fills |
| `--border` | `#c6c6cd` | Card borders, dividers |

**Typography:** System sans via shadcn; `font-bold uppercase tracking-wide` for section headers; `tabular-nums` for percentages.

**Cards:** `rounded-lg border border-border bg-card p-4 shadow-sm` with hover elevation.

**Buttons:** Primary actions use `--action` (near-black); destructive uses `--destructive`.

**Consistency:** New pages should use the protected layout (`AppSidebar` + `PageTransition`), existing card/button patterns, and the shared color tokens. Do not redesign pages without explicit approval.

---

## Current Status

| Module | Status |
|---|---|
| Authentication (Supabase Auth + profiles) | ✅ Complete |
| Global libraries (tactics, languages, nameplates) | ✅ Complete |
| Campaign Type templates (DB-first) | ✅ Complete |
| Campaign Builder V2 (variants) | ✅ Complete |
| Structure generation + reconciliation | ✅ Complete |
| Work Tracker (drag-and-drop Kanban) | ✅ Complete |
| Tracker history (Postgres trigger) | ✅ Complete |
| Campaign Timeline (generate + edit + export) | ✅ Complete |
| Dashboard (3×2 KPI grid + charts) | ✅ Complete |
| Pacing Phase 1 (ITTT July + Google Sheets) | ✅ Complete |
| Dashboard ↔ Pacing integration | 🚧 Not started |
| Newcomer campaign type / pacing view | 🚧 Not implemented |
| Scheduled pacing sync (cron) | 🚧 Not implemented |
| Notifications | 🚧 Not implemented |
| Campaign copy flow | 🚧 Schema exists, UI not built |
| Full Supabase RLS hardening | 🚧 Partial (pacing has admin policies) |

---

## Known Limitations

1. **Pacing supports only ITTT July** — single `pacing_views` row (`ittt-july`); Newcomer and other views are not built
2. **No scheduled sync** — pacing sync is manual (admin button) or via `npm run pacing:validate` CLI
3. **Pacing regions ≠ Campaign Builder regions** — pacing uses reporting tokens (OTDA, SWOTDA, etc.) parsed from sheet campaign names, not the template hierarchy
4. **Dashboard does not include pacing data** — separate module and data source
5. **Campaign type stored as text** on `campaigns` — no FK constraint
6. **In-code template fallback** for P&S and ITTT still exists in `lib/campaign-templates.ts` when DB has no region rows
7. **Structure generation prunes obsolete structures** — structures removed from builder config are deleted (cascade); tracker items for removed structures are lost
8. **Desktop-optimized UI** — Tracker drag-and-drop is not mobile-responsive
9. **Schema is manually applied** — no migration runner; drift must be reconciled in `schema.sql`
10. **Service account secrets** must be configured per environment (local file or Vercel env var)

---

## Future Development

See [future-roadmap.md](./future-roadmap.md) for planned work across short, medium, and long term.

---

## Documentation Map

| Document | Contents |
|---|---|
| [architecture.md](./architecture.md) | Routing, auth, server actions, component hierarchy, Mermaid diagrams |
| [database.md](./database.md) | Every table — purpose, columns, relationships, business meaning |
| [business-rules.md](./business-rules.md) | All implemented business rules |
| [modules.md](./modules.md) | Per-module overview (Dashboard, Auth, Home, etc.) |
| [tracker.md](./tracker.md) | Work Tracker workflow, statuses, drag-and-drop |
| [campaign-builder.md](./campaign-builder.md) | Templates, structure generation, variants |
| [timeline.md](./timeline.md) | Timeline generation, grouping, formatting |
| [pacing.md](./pacing.md) | Google Sheets, sync, calculations, UI |
| [deployment.md](./deployment.md) | Env vars, credentials, production checklist |
| [changelog.md](./changelog.md) | Version history by feature |
| [future-roadmap.md](./future-roadmap.md) | Planned improvements and technical debt |

### Maintenance rule

When a significant feature is added or modified, update the relevant doc in `/docs/`. The documentation must always reflect the current implementation — no placeholders.
