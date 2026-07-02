# Changelog

All major milestones and architectural changes are recorded here.

---

## [V2.0] – 2026-06 – Campaign Builder V2: Variant Architecture

**Branch**: `feature/structure-builder-v2`

### New Features
- **Variant hierarchy**: Social tactic now supports 4 creative variants: Regular, Animated, Video, Carousel
- **Dynamic tactic enablement**: Tactics without any nameplates are automatically disabled and excluded from generation; no manual toggle needed
- **Variant sub-tabs**: Social tactic tab in Campaign Builder shows pill-style sub-tabs for each variant
- **Disabled tactic UI**: Disabled tactics shown with dashed border, "off" badge, tooltip explaining why

### Schema Changes (run manually)
```sql
ALTER TABLE campaign_structures
  ADD COLUMN IF NOT EXISTS variant TEXT NOT NULL DEFAULT 'Regular';

ALTER TABLE campaign_type_region_tactic_nameplates
  ADD COLUMN IF NOT EXISTS variant TEXT NOT NULL DEFAULT 'Regular';

-- Unique indexes updated to include variant
```

### Files Changed
- `lib/variants.ts` — new: `DEFAULT_VARIANT`, `SOCIAL_VARIANTS`, `variantKey()`, `parseVariantKey()`
- `types/database.ts` — `variant` field added to `CampaignStructure` + `CampaignTypeRegionTacticNameplate`
- `supabase/schema.sql` — additive ALTER TABLE blocks appended
- `app/(protected)/campaigns/actions.ts` — `GenerateNodeInput` includes optional `variant`
- `app/(protected)/campaign-types/actions.ts` — `TemplateRegionInput.tacticNameplates` includes optional `variant`
- `app/(protected)/campaign-builder/[campaignId]/page.tsx` — composite `variantKey` map keys
- `app/(protected)/campaign-types/[id]/page.tsx` — composite `variantKey` map keys
- `components/campaign-type-builder.tsx` — Social variant sub-tabs, disabled hint, composite keys throughout
- `app/(protected)/campaigns/[id]/page.tsx` — `variant` in structure query + `StructureData`
- `components/tracker-workspace.tsx` — dedup tactic tabs by `tacticId`, union variant structures

---

## [V1.6] – 2026-06 – Dashboard V2 Layout

### Features
- Dashboard redesigned from 3-row mixed-width layout to clean **3×2 equal-card grid**
- Overall Progress card now includes embedded KPI row (Total Ads, Live/Active, Pending, Approval)
- Separate "Overview" section removed (KPIs consolidated into Overall Progress card)
- Tactic Overview and Region Overview "View detailed" footer links removed
- Row 2 now: Daily Go-Live Trend | Pending Work by Region | Region × Tactic Matrix

### Files Changed
- `components/dashboard-client.tsx` — layout restructure, new `KpiBox` component, `CompletionCard` footer made optional

---

## [V1.5] – 2026 – Campaign Type Template System (V2 Builder)

### Features
- Admin can configure campaign type templates (regions + languages + nameplates per tactic) in the DB
- DB-first template resolution with in-code fallback
- Campaign Builder hub page at `/campaign-builder` grouping campaigns by type
- `CampaignTypeBuilder` component serves both template editing and campaign building modes
- Drag-and-drop nameplate and language selection per region
- Quick-create for nameplates and languages inline

### Schema Changes
- Added `campaign_types`, `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` tables

---

## [V1.4] – 2026 – Dashboard

### Features
- Real-time campaign progress dashboard at `/dashboard`
- 5 aggregation widgets: Overview KPIs, Tactic Overview, Region Overview, Region × Tactic Matrix, Daily Go-Live Trend, Pending by Region
- Campaign type scope filter
- `lib/dashboard-stats.ts` pure aggregation helpers
- SVG `DonutChart` and `LineChart` components

---

## [V1.3] – 2026 – Campaign Timeline

### Features
- Auto-generated in-market status reports from tracker history
- Date range filter, campaign scope filter
- `buildTimelineReport()` with Eastern Canada timezone, Oxford comma formatting
- "Fully Live by X" vs "X onwards" coverage logic
- In-UI editor with validation engine
- Copy + export

---

## [V1.2] – 2026 – Work Tracker

### Features
- Drag-and-drop Kanban tracker UI
- `campaign_tracker_items` table with status model
- `campaign_tracker_history` append-only log with Postgres trigger
- Social tactic approval_pending intermediate status
- Progress bar and per-item history modal

---

## [V1.1] – 2026 – Campaign Structures

### Features
- `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates` tables
- `generateCampaignStructures()` server action (idempotent, additive)
- Structure Builder classic UI

---

## [V1.0] – 2026 – Foundation

### Features
- Next.js 16 App Router + Supabase project setup
- Supabase Auth with `profiles` table (admin/team roles)
- Protected layout with auth gate
- Home page: Campaigns list + Language library + Nameplate library
- Campaign CRUD
- Global tactics, regions, languages, nameplates libraries
