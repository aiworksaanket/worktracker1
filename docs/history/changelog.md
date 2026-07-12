# Changelog

> Canonical changelog for Work Tracker. Continue appending entries here.

See [../CHANGELOG.md](../CHANGELOG.md) for the full version history, or read inline below.

---

## [V2.1] – 2026-07 – Campaign Pacing (Phase 1) + Devin AI Handoff

### Features
- Pacing module at `/pacing/ittt-july`
- Google Sheets service account integration
- Connection validation (UI + CLI)
- ITTT July importer with worksheet patterns
- Pacing calculations (weighted rollups)
- Horizontal progress bars with light color palette
- Project Brain documentation (`docs/`)
- Devin AI handoff package (PROJECT_CONTEXT, PROJECT_RULES, AI_HANDOFF, etc.)

### Schema
- `pacing_views`, `pacing_campaign_rows`, `pacing_region_rollups`, `pacing_sync_runs`
- `is_live` column on `pacing_campaign_rows`

---

## [V2.0] – 2026-06 – Campaign Builder V2: Variant Architecture

- Social variant sub-types (Regular, Animated, Video, Carousel)
- Dynamic tactic enablement
- Structure reconciliation (prune obsolete)

---

## [V1.6] – 2026-06 – Dashboard V2 Layout

- 3×2 equal-card grid
- KPIs consolidated into Overall Progress card

---

## [V1.5] – 2026 – Campaign Type Template System

- DB-first template resolution
- Campaign Builder hub page
- CampaignTypeBuilder dual-mode component

---

## [V1.4] – 2026 – Dashboard

- Real-time KPI dashboard
- Pure aggregation helpers
- SVG charts

---

## [V1.3] – 2026 – Campaign Timeline

- Auto-generated in-market status reports
- Eastern Canada timezone, Oxford formatting
- In-UI editor, copy, export

---

## [V1.2] – 2026 – Work Tracker

- Drag-and-drop Kanban
- Tracker history with Postgres trigger
- Social approval flow

---

## [V1.1] – 2026 – Campaign Structures

- Structure tables + generation action

---

## [V1.0] – 2026 – Foundation

- Next.js + Supabase + Auth + Libraries + Campaign CRUD

---

Full detailed changelog with file lists: [../CHANGELOG.md](../CHANGELOG.md)
