# PROJECT_CONTEXT.md — Work Tracker Save State

> **Outdated handoff snapshot.** For current truth use **[`docs/BRAIN.md`](docs/BRAIN.md)** and [`docs/README.md`](docs/README.md).  
> This file is kept for historical Devin handoff context only.

---

## Current Version

| Item | Value |
|---|---|
| Package version | `0.1.0` |
| Documentation | See `docs/BRAIN.md` (post security-hardening) |
| Next.js | **16.2.12** (was 16.2.9 at older handoff) |
| React | 19.2.4 |
| TypeScript | 5.x |
| Node (dev environment) | v22.x |

---

## What This Project Is

**Work Tracker** is an internal campaign operations platform for Toyota Canada's digital advertising team. It manages the full lifecycle: campaign templates → structure generation → execution tracking → timeline reports → dashboard analytics → budget pacing from Google Sheets.

**Users:** Toyota Canada employees only. Roles: `admin` (full) and `team` (tracker updates).

**Supabase project:** `puvkcziwfrulxzugtoys` ("Worktracker")

---

## Current Architecture

- **Next.js 16 App Router** — server-first pattern
- **Supabase** — PostgreSQL + Auth (cookie-based SSR)
- **Google Sheets API** — pacing data sync via service account
- **Proxy layer** — `proxy.ts` handles session refresh (Next.js 16 proxy, formerly middleware)
- **Server Actions** — all mutations co-located with routes
- **Minimal client state** — Server Components fetch; Client Components for interactivity only

See [docs/architecture.md](docs/architecture.md) for full diagrams.

---

## Sidebar Navigation Order (current)

1. Dashboard
2. Campaign Pacing
3. Tracker
4. Campaign Timeline
5. Campaign Builder

---

## Module Status

| Module | Route | Status | Notes |
|---|---|---|---|
| Authentication | `/login` | ✅ Complete | Supabase Auth + `profiles` roles |
| Dashboard | `/dashboard` | ✅ Complete | 3×2 KPI grid, scope filter |
| Campaign Pacing | `/pacing/ittt-july` | ✅ Phase 1 | ITTT July only; manual sync |
| Work Tracker | `/tracker`, `/campaigns/[id]` | ✅ Complete | Drag-and-drop Kanban |
| Campaign Timeline | `/timeline` | ✅ Complete | Read-only report generator |
| Campaign Builder | `/campaign-builder`, `/campaign-types/[id]` | ✅ Complete | V2 with Social variants |
| Google Sheets Sync | Pacing admin actions | ✅ Complete | Validate + manual sync |
| Home / Libraries | `/` (protected) | ✅ Complete | Campaigns, languages, nameplates |
| Dashboard ↔ Pacing | — | 🚧 Not started | Separate data sources |
| Newcomer pacing view | — | 🚧 Not implemented | Schema supports multiple views |
| Scheduled pacing sync | — | 🚧 Not implemented | Manual sync only |
| Campaign copy | — | 🚧 Not implemented | `copied_from_campaign_id` exists |
| Notifications | — | 🚧 Not planned | Future |
| Full Supabase RLS | — | 🚧 Partial | Pacing has admin policies |

---

## Current Priorities (recommended next work)

1. **Newcomer pacing view** — second `pacing_views` row + importer
2. **Dashboard pacing integration** — show pacing KPIs on main dashboard
3. **Scheduled sync** — Vercel cron or Supabase pg_cron
4. **Full RLS hardening** — beyond pacing admin policies
5. **Remove in-code template fallback** — once P&S/ITTT confirmed in DB
6. **Campaign copy flow** — use existing schema column

---

## Known Limitations

1. Pacing supports **ITTT July only** (`ittt-july` view slug)
2. **No scheduled sync** — admin must click Sync manually
3. **Pacing regions ≠ Builder regions** — parsed from sheet campaign names
4. **Dashboard excludes pacing data**
5. **`campaigns.campaign_type` is text** — no FK to `campaign_types`
6. **Schema manually applied** — no migration runner
7. **Structure generation prunes** obsolete structures (cascade deletes tracker items)
8. **Desktop-optimized** — Tracker not mobile-responsive
9. **ESLint has 7 errors** — react-hooks/set-state-in-effect (build still passes)
10. **`tsx` not in devDependencies** — `npm run pacing:validate` needs `npx tsx`

---

## Technical Debt

| Item | Severity |
|---|---|
| Duplicate docs (uppercase + lowercase in `/docs/`) | Low |
| Unused components: `sidebar.tsx`, `top-nav.tsx`, `structure-builder-v2.tsx` | Low |
| Unused file: `lib/pacing/sample-data.ts` | Low |
| Unused dependency: `zustand` (in package.json, never imported) | Low |
| Legacy routes still exist (`/campaigns/[id]/builder`, etc.) | Low |
| Partial RLS — app-layer auth is primary enforcement | Medium |
| No automated test suite | Medium |
| Service account key in local `secrets/` (gitignored) | Medium — rotate if exposed |

---

## Database Overview

**Canonical schema:** `supabase/schema.sql` (manually applied)

| Category | Tables |
|---|---|
| Auth | `profiles` |
| Libraries | `tactics`, `regions`, `languages`, `nameplates` |
| Campaigns | `campaigns` |
| Templates | `campaign_types`, `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` |
| Structures | `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates` |
| Tracker | `campaign_tracker_items`, `campaign_tracker_history` |
| Pacing | `pacing_views`, `pacing_campaign_rows`, `pacing_region_rollups`, `pacing_sync_runs` |

See [docs/database.md](docs/database.md).

---

## Current Integrations

| Integration | Status | Config |
|---|---|---|
| Supabase Auth | ✅ Active | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` |
| Google Sheets (Pacing) | ✅ Active | `PACING_SPREADSHEET_ID`, `GOOGLE_APPLICATION_CREDENTIALS` or `GOOGLE_SERVICE_ACCOUNT_JSON`, `PACING_LIVE_SYNC_ENABLED` |
| Vercel (deployment) | Expected | Standard Next.js deploy |

---

## Important Folders

| Path | Purpose |
|---|---|
| `app/(protected)/` | All authenticated routes + server actions |
| `components/` | React UI (module workspaces + shadcn primitives) |
| `components/pacing/` | Pacing module UI |
| `lib/` | Business logic (pure helpers, no React in most files) |
| `lib/pacing/` | Pacing calculations, rollups, status |
| `lib/pacing-sync/` | Google Sheets fetch, sync, validation |
| `supabase/schema.sql` | Canonical DB schema |
| `types/database.ts` | Domain types |
| `docs/` | Full documentation knowledge base |
| `scripts/` | CLI utilities (`validate-pacing-connection.ts`) |
| `secrets/` | Local Google credentials (gitignored) |

---

## Build & Quality Status (handoff snapshot)

| Check | Result |
|---|---|
| `npm run build` | ✅ Passes |
| `npx tsc --noEmit` | ✅ Passes |
| `npm run lint` | ⚠️ 7 errors, 14 warnings (non-blocking for build) |
| Secrets in git | ✅ None tracked (`secrets/` gitignored) |
| Documentation | ✅ Comprehensive `/docs/` + root context files |

---

## Documentation Map

| Start here | File |
|---|---|
| Quick onboarding | [docs/START_HERE.md](docs/START_HERE.md) |
| Project brain | [docs/brain.md](docs/brain.md) |
| AI handoff guide | [AI_HANDOFF.md](AI_HANDOFF.md) |
| Engineering rules | [PROJECT_RULES.md](PROJECT_RULES.md) |
| Current status | [PROJECT_STATUS.md](PROJECT_STATUS.md) |
| Architecture | [docs/architecture.md](docs/architecture.md) |
| Business rules | [docs/business-rules.md](docs/business-rules.md) |
| Security | [docs/security.md](docs/security.md) |
