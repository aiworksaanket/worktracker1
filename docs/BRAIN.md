# BRAIN.md – Project Permanent Memory

> **Every AI assistant and every developer must read this document before making any change to the codebase.**
> This is the single source of truth for what this project is, how it works, and how it must evolve.

---

## What This Platform Is

WorkTracker is a **campaign operations platform** for Toyota Canada's digital advertising team.

It replaces manual spreadsheets. It tracks which ads are live, which are pending, and which are waiting for approval — across multiple regions, tactics, nameplates, and languages.

It is an internal tool. Users are Toyota Canada employees. There is no public-facing component.

---

## The Core Problem It Solves

Toyota Canada runs large digital advertising campaigns with many combinations:
- Multiple **regions** (CEN, PAC, PRA, QUB, ATL, …)
- Multiple **tactics** (Display, Demand Gen, YouTube, Social, 3P Tags)
- Multiple **nameplates** (vehicle models: Tacoma, Corolla, RAV4, …)
- Multiple **languages** (English, French, Mandarin, Hindi, Punjabi, …)

Without a system, tracking which ads are live vs. pending is done in spreadsheets. This is error-prone and slow.

WorkTracker generates the complete matrix of tracker items from a template, and lets the team update statuses with drag-and-drop.

---

## Platform Vision

The platform should eventually cover:
1. Campaign template configuration by admins
2. One-click generation of tracker items
3. Team status updates with drag-and-drop
4. Auto-generated in-market status reports (Timeline)
5. Real-time progress dashboards

Today, features 1–5 are all implemented.

---

## Core Architecture (Must Understand)

### Data Hierarchy

```
Campaign Type (template)
  └── Campaign Type Regions
        ├── Default Languages per region
        └── Default Nameplates per (region × tactic × variant)

Campaign (instance of a type)
  └── Campaign Structures (generated from template)
        ├── Campaign Structure Languages
        ├── Campaign Structure Nameplates
        └── Campaign Tracker Items  ← one per (nameplate × language)
              └── Campaign Tracker History  ← append-only event log
```

### The Generation Model

Generation is a **one-time, additive, idempotent** process:

1. Admin configures a **Campaign Type** template (regions + nameplates + languages per tactic)
2. Admin creates a **Campaign** (instance of that type, with date range and status)
3. Admin generates **Campaign Structures** via `generateCampaignStructures` in `campaigns/actions.ts`
4. Generation creates one `campaign_tracker_item` per `(nameplate × language)` per structure
5. **Nothing is ever deleted.** Generation only adds rows that don't exist yet.
6. The unique key for a structure is `(campaign_id, tactic_id, region_name, variant)`

### The Status Model

Every tracker item has exactly one status: `pending | approval_pending | live`

- `pending` → not started
- `approval_pending` → submitted for review (Social tactic only)
- `live` → in-market / complete

Progress = `live / total`. Approval is **not** counted as done.

A Postgres trigger (`log_tracker_status_change`) writes an immutable row to `campaign_tracker_history` on every status change. This history is the source of truth for the Timeline.

---

## Module Map

| Module | Route | Key Component | Key Server File |
|---|---|---|---|
| Home | `/` | — | `app/(protected)/page.tsx` |
| Dashboard | `/dashboard` | `dashboard-client.tsx` | `dashboard/page.tsx` |
| Campaign Builder | `/campaign-builder` | `campaign-type-builder.tsx` | `campaign-builder/[id]/page.tsx` |
| Campaign Type Editor | `/campaign-types/[id]` | `campaign-type-builder.tsx` | `campaign-types/[id]/page.tsx` |
| Work Tracker | `/campaigns/[id]` | `tracker-workspace.tsx` | `campaigns/[id]/page.tsx` |
| Timeline | `/timeline` | `timeline-workspace.tsx` | `timeline/actions.ts` |

---

## The Campaign Type Builder

The `CampaignTypeBuilder` component (`components/campaign-type-builder.tsx`) is the single most complex component.

It is used in **two modes**:
1. **Template Mode** — editing a Campaign Type's default template (`/campaign-types/[id]`)
2. **Campaign Mode** — building a specific campaign's structure before generation (`/campaign-builder/[campaignId]`)

Key concepts:
- Regions are displayed in a sidebar with parent/child grouping
- Each region has: selected languages + selected nameplates per (tactic × variant)
- Tactic tabs switch between Display, Demand Gen, YouTube, Social, 3P Tags
- Social tactic shows **variant sub-tabs**: Regular, Animated, Video, Carousel
- The internal map key is `variantKey(tacticId, variant)` = `"tacticId::variant"`
- A tactic is **Enabled** if ≥1 nameplate exists in any region+variant; otherwise **Disabled** (shown with dashed border + "off" badge)
- Save calls `saveCampaignTypeTemplate` → writes to `campaign_type_region_tactic_nameplates`
- Generate calls `generateCampaignStructures` → writes to `campaign_structures` + `campaign_tracker_items`

---

## The Variant Architecture (V2)

Introduced to solve: "Social has multiple creative types (Regular, Animated, Video, Carousel)"

**Rule**: Every `campaign_structure` and `campaign_type_region_tactic_nameplate` row has a `variant` column (TEXT, default `'Regular'`).

- Non-Social tactics: always `variant = 'Regular'`
- Social tactic: can be `Regular | Animated | Video | Carousel`
- All existing rows were migrated automatically via column DEFAULT
- Composite map key in the UI: `"tacticId::variant"` parsed by `parseVariantKey()`
- Helper constants in `lib/variants.ts`
- Dashboard, Timeline: combine all Social variants under "Social" — no redesign needed
- Tracker: shows all variant structures under one tactic tab (unioned)

---

## What Must Never Change Without Approval

1. **The generation model** — additive-only, no deletes, idempotent upserts
2. **The status model** — `pending | approval_pending | live`; progress = `live/total`
3. **The trigger** — `log_tracker_status_change` is the source of truth for the Timeline
4. **Role enforcement** — every server action must call `requireAdmin()` or `requireUser()`
5. **The `schema.sql` pattern** — always additive, always idempotent, manually applied
6. **The fallback template system** — `lib/campaign-templates.ts` is a DB fallback, not the source of truth

---

## Rules for AI Assistants

1. **Read the relevant docs before writing code.** Never guess at architecture.
2. **Do not change business logic** without explicit user approval.
3. **Do not redesign pages** without explicit user approval.
4. **Prefer additive changes.** Never remove existing functionality.
5. **Run `npx tsc --noEmit` after every change** to verify TypeScript is clean.
6. **Do not auto-run destructive commands** (DELETE queries, schema drops, file deletions).
7. **The database schema is not auto-migrated.** Always append to `supabase/schema.sql` and note "run manually".
8. **Server actions must re-verify auth.** Never trust client-sent role information.
9. **If you are unsure, ask.** Do not invent behaviour.
10. **Check `lib/variants.ts` before touching anything tactic/Social-related.**

---

## Key File Quick Reference

| File | What it does |
|---|---|
| `lib/auth.ts` | `requireAdmin()`, `requireUser()`, `getSessionProfile()` |
| `lib/variants.ts` | `DEFAULT_VARIANT`, `SOCIAL_VARIANTS`, `variantKey()`, `parseVariantKey()` |
| `lib/campaign-templates.ts` | In-code fallback templates + `orderTactics()` + `TACTIC_DISPLAY_ORDER` |
| `lib/templates.ts` | DB-first template resolver → `resolveCampaignTypeTemplate()` |
| `lib/dashboard-stats.ts` | All Dashboard aggregation (pure functions, no React) |
| `lib/timeline.ts` | Timeline report model + `buildTimelineReport()` |
| `lib/timeline-validation.ts` | Pure validation engine with fix functions |
| `types/database.ts` | All domain types + Supabase `Database` type |
| `supabase/schema.sql` | Full DB schema — run manually |
| `campaigns/actions.ts` | `generateCampaignStructures()`, `quickCreateNameplate()` |
| `campaign-types/actions.ts` | `saveCampaignTypeTemplate()` |
| `timeline/actions.ts` | `generateTimeline()` |

---

## Data Flow Summary

```
[Admin configures Campaign Type template]
        ↓
campaign_type_regions
campaign_type_region_languages
campaign_type_region_tactic_nameplates
        ↓
[Admin creates Campaign]
        ↓
campaigns
        ↓
[Admin clicks Generate]
        ↓
campaign_structures (unique on campaign_id + tactic_id + region_name + variant)
campaign_structure_languages
campaign_structure_nameplates
campaign_tracker_items (one per nameplate × language)
        ↓
[Team updates status via drag-and-drop]
        ↓
campaign_tracker_items.status updated
        ↓ (Postgres trigger fires)
campaign_tracker_history (append-only)
        ↓
Timeline reads history → generates report
Dashboard reads tracker_items → aggregates KPIs
```

---

## Important Constraints

- **Social approval flow**: Social tracker items pass through `approval_pending` before `live`. Other tactics go directly `pending → live`.
- **Region naming**: Regions are stored as plain text in `campaign_structures.region_name` — there is no FK to the `regions` table.
- **Tactic ordering**: `TACTIC_DISPLAY_ORDER` in `lib/campaign-templates.ts` defines UI tab order globally.
- **Timezone**: Timeline uses Eastern Canada time (`America/Toronto`) for day grouping.
- **No RLS**: Row-Level Security is enforced at the application layer via `requireAdmin()`. Full RLS hardening is a planned future phase.
