# Roadmap

---

## ✅ Completed

### Phase 1 – Foundation
- Supabase project setup with auth (Supabase Auth)
- `profiles` table with `admin` / `team` roles
- Protected layout with auth gate
- Home page with campaigns list + global libraries (Languages, Nameplates)
- Campaign CRUD (create, list, status management)
- Global library management (tactics, languages, nameplates)

### Phase 2 – Campaign Structures
- `campaign_structures` table (campaign × tactic × region)
- `campaign_structure_languages` and `campaign_structure_nameplates` join tables
- Structure Builder (classic/legacy) UI
- Generation via `generateCampaignStructures()` (idempotent, additive)

### Phase 3 – Work Tracker
- `campaign_tracker_items` table
- `campaign_tracker_history` append-only event log
- `log_tracker_status_change` Postgres trigger
- Tracker UI with drag-and-drop Kanban board
- Social approval_pending intermediate status
- Progress bar (live / total)
- History modal per item

### Phase 4 – Campaign Type Templates
- `campaign_types` table
- `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` tables
- Campaign Type Template editor UI (`CampaignTypeBuilder` component)
- `saveCampaignTypeTemplate()` server action
- DB-first template resolution with in-code fallback (`lib/templates.ts`)
- Campaign Builder hub page (`/campaign-builder`)
- Integration with `generateCampaignStructures()` for template-driven generation

### Phase 5 – Timeline
- `generateTimeline()` server action (read-only)
- `buildTimelineReport()` with Oxford-comma formatting + Eastern Canada timezone
- "Fully live by X" vs "X onwards" coverage logic
- Timeline validation engine (`lib/timeline-validation.ts`)
- Timeline editor + copy + export
- `TimelineWorkspace` component

### Phase 6 – Dashboard
- `DashboardClient` component with 3×2 card layout
- `lib/dashboard-stats.ts` — pure aggregation helpers
- Dashboard cards: Overall Progress, Tactic Overview, Region Overview, Region × Tactic Matrix, Daily Go-Live Trend, Pending Work by Region
- Campaign type scope filter
- `DonutChart`, `LineChart` SVG components

### Phase 7 – Campaign Builder V2 (Variant Architecture)
- `variant` column added to `campaign_structures` and `campaign_type_region_tactic_nameplates`
- `lib/variants.ts` with `DEFAULT_VARIANT`, `SOCIAL_VARIANTS`, `variantKey()`, `parseVariantKey()`
- Social tactic variant sub-tabs in `CampaignTypeBuilder`
- Tactic enablement logic (enabled = has ≥1 nameplate in any region+variant)
- Disabled tactic UI hint (dashed border + "off" badge + tooltip)
- `generateCampaignStructures()` updated to include variant in upsert key
- `saveCampaignTypeTemplate()` updated to scope by variant
- Page loaders updated to composite `variantKey` map keys
- Tracker deduplication by `tacticId` for variant structures
- Dashboard and Timeline unchanged (naturally handle multi-variant)

---

## 🔄 In Progress

- Branch `feature/structure-builder-v2` — ahead of `origin/main`; pending merge/push

---

## 📋 Planned

### Near Term

- **Git push and merge** — current V2 changes need to be committed and pushed
- **Schema migration apply** — the additive SQL in `supabase/schema.sql` (variant columns) needs to be run in the production Supabase SQL editor
- **P&S in-code fallback removal** — once P&S template is confirmed stable in DB, remove `CAMPAIGN_TEMPLATES["P&S"]` from `lib/campaign-templates.ts`
- **Supabase RLS** — implement Row-Level Security policies at the DB level to harden authorization beyond application-layer checks

### Medium Term

- **Campaign copy** — `copied_from_campaign_id` column exists on `campaigns` but copy flow is not yet implemented
- **Locked campaign state** — `status: "locked"` exists in the schema but is not enforced in the UI
- **Archived campaign management** — archive workflow and display
- **3P Tags tactic full support** — currently supported in builder but may need specific UI handling

### Long Term

- **Analytics module** — deeper reporting beyond current Dashboard (e.g. cost, impressions, CTR if integrated with ad platforms)
- **Multi-language Timeline** — Timeline reports in French for QUB/ATL regions
- **API integrations** — pull nameplate lists from a DMS or CM platform automatically
- **Mobile-responsive Work Tracker** — current UI is desktop-optimized
- **Notifications** — alert team members when items need approval or campaigns go live

---

## 🔧 Technical Debt

| Item | Notes |
|---|---|
| In-code template fallback | Remove once all types are in DB |
| `regions` table not FK'd in structures | Intentional but worth a future audit |
| Classic structure builder routes | `campaigns/[id]/builder`, `campaigns/[id]/structure`, `campaigns/[id]/tracker`, `campaigns/[id]/regions/` — legacy paths that may be deprecated |
| No database-level RLS | Auth is app-layer only |
| `store/` directory is empty | zustand placeholder — not yet used |
| `utils/` directory is empty | Utility placeholder |
| `hooks/` directory is empty | Custom hooks placeholder |
| Dashboard `PREFERRED_TACTIC_ORDER` differs from builder's `TACTIC_DISPLAY_ORDER` | Should be unified |
