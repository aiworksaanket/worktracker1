# Changelog

Structured history of major features and architectural changes. Continue appending to this file as the project evolves.

---

## [V2.1] – 2026-07 – Campaign Pacing (Phase 1)

### Features
- **Pacing module** at `/pacing/ittt-july` with KPI row and 2×2 tactic card grid
- **Google Sheets integration** via service account (local file or inline JSON)
- **Connection validation** — read-only worksheet/column inspection before sync
- **ITTT July importer** — worksheet pattern filtering, region parsing, YouTube not-live rule
- **Pacing calculations** — expected spend, weighted rollups, threshold classification
- **Horizontal progress bars** per region with light color palette (red/green/blue)
- **Admin sync** — manual sync button with audit log in `pacing_sync_runs`

### Schema changes (run manually)
- Added `pacing_views`, `pacing_campaign_rows`, `pacing_region_rollups`, `pacing_sync_runs`
- Added `is_live` column on `pacing_campaign_rows`
- Seeded `ittt-july` pacing view

### Files added
- `lib/pacing/*` — calculate, status, rollups, constants, view-import, load-overview
- `lib/pacing-sync/*` — config, fetch-rows, run-sync, validate-connection, google-auth, column-headers
- `components/pacing/*` — overview client, tactic card, bar, KPI row, legend, validation report
- `app/(protected)/pacing/*` — pages, actions
- `scripts/validate-pacing-connection.ts`

---

## [V2.0] – 2026-06 – Campaign Builder V2: Variant Architecture

### Features
- **Variant hierarchy**: Social tactic supports Regular, Animated, Video, Carousel
- **Dynamic tactic enablement**: Tactics without nameplates auto-disabled
- **Variant sub-tabs** in Campaign Builder for Social
- **Disabled tactic UI**: dashed border, "off" badge, tooltip
- **Structure reconciliation**: generation prunes obsolete structures

### Schema changes (run manually)
- `variant TEXT NOT NULL DEFAULT 'Regular'` on `campaign_structures` and `campaign_type_region_tactic_nameplates`
- Unique indexes updated to include variant

### Files changed
- `lib/variants.ts` — new
- `components/campaign-type-builder.tsx` — Social sub-tabs, composite keys
- `app/(protected)/campaigns/actions.ts` — variant in generation
- `components/tracker-workspace.tsx` — dedup tactic tabs by tacticId

---

## [V1.6] – 2026-06 – Dashboard V2 Layout

### Features
- Dashboard redesigned to **3×2 equal-card grid**
- Overall Progress card includes embedded KPI row
- Row 2: Daily Go-Live Trend | Pending Work by Region | Region × Tactic Matrix

### Files changed
- `components/dashboard-client.tsx` — layout restructure
- `components/dashboard-charts.tsx` — DonutChart, LineChart

---

## [V1.5] – 2026 – Campaign Type Template System

### Features
- Admin configures campaign type templates in DB
- DB-first template resolution with in-code fallback
- Campaign Builder hub at `/campaign-builder`
- `CampaignTypeBuilder` dual-mode component
- Quick-create nameplates and languages inline

### Schema changes
- Added `campaign_types`, `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates`

---

## [V1.4] – 2026 – Dashboard

### Features
- Real-time campaign progress dashboard at `/dashboard`
- 6 aggregation widgets with scope filter
- `lib/dashboard-stats.ts` pure helpers
- SVG DonutChart and LineChart

---

## [V1.3] – 2026 – Campaign Timeline

### Features
- Auto-generated in-market status reports from tracker history
- `buildTimelineReport()` with Eastern Canada timezone
- "Fully Live by X" vs "X onwards" coverage logic
- Timeline validation engine, in-UI editor, copy + export

---

## [V1.2] – 2026 – Work Tracker

### Features
- Drag-and-drop Kanban tracker UI
- `campaign_tracker_items` with status model
- `campaign_tracker_history` append-only log with Postgres trigger
- Social `approval_pending` intermediate status
- Progress bar and per-item history modal

---

## [V1.1] – 2026 – Campaign Structures

### Features
- `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates`
- `generateCampaignStructures()` server action
- Structure Builder classic UI

---

## [V1.0] – 2026 – Foundation

### Features
- Next.js 16 App Router + Supabase
- Supabase Auth with `profiles` (admin/team roles)
- Protected layout with auth gate + sidebar navigation
- Home page: campaigns list + language/nameplate libraries
- Campaign CRUD
- Global tactics, regions, languages, nameplates libraries

---

## Documentation

- [V2.1] – 2026-07 – Project Brain knowledge base created (`docs/brain.md` and module docs)
