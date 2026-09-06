# WorkTracker360 — Project Brain

> **Single source of truth for humans and AI.**  
> Read this before changing code. If a doc disagrees with this file, **this file wins** — then fix the other doc.

Last verified against: `main` @ security-hardening release (`afd3a60`, July 2026).

---

## What this product is

**WorkTracker360** (repo: `worktracker`) is an **internal** campaign operations app for Toyota Canada’s digital advertising team.

It helps the team:

1. Build campaign structures (regions × tactics × variants × languages × nameplates)
2. Track which ads are pending / approval-pending / live
3. Generate client-facing Timeline reports
4. View/export Campaign Status sheets (read-only client spreadsheet from Tracker dates)
5. See Dashboard progress
6. Sync budget pacing from Google Sheets

There is **no public signup**. Users are created manually in Supabase Auth.

---

## Tech stack (current)

| Layer | Technology |
|---|---|
| App | Next.js **16.2.12** App Router, React **19.2.4**, TypeScript 5 |
| UI | Tailwind CSS 4, shadcn/ui, lucide-react, @dnd-kit |
| Data | Supabase Auth + Postgres + RLS (partial) |
| Server I/O | Next.js Server Actions (`"use server"`) |
| Pacing | Google Sheets API (`googleapis`) — **read-only** from Sheets |
| Host | Typically Vercel |

**Important:** This is Next.js 16 — APIs differ from older training data. Prefer `node_modules/next/dist/docs/` and this repo’s patterns.

---

## Intentional permission model

This is a **trusted internal tool**.

**Product decision:** every authenticated teammate may perform **operational** work:

- Update tracker items
- Trigger pacing sync
- Use day-to-day campaign workflows

The database still has roles `admin` | `team` on `profiles.role`. Some UI and Server Actions still call `requireAdmin()` for destructive or template-admin work (delete campaign, generate structures, edit campaign types, change campaign lifecycle status, validate Sheets connection).

**Do not “fix” operational access by locking sync or tracker to admin** unless product owners change that decision.

`profiles.role` **cannot** be changed from an authenticated app session (trigger + column grants). Role changes are done in SQL Editor / service role.

---

## How a request flows

```mermaid
flowchart TD
  Browser[Browser] --> Proxy[proxy.ts session refresh]
  Proxy --> Layout[Protected layout getSessionProfile]
  Layout --> Page[Server Component page]
  Page --> UI[Client components]
  UI --> Action["use server" Server Action]
  Action --> Auth[requireUser / requireAdmin]
  Action --> Val[lib/validation]
  Action --> SB[Supabase server client]
  SB --> PG[(Postgres + RLS)]
```

1. `proxy.ts` refreshes the Supabase cookie and redirects guests away from protected routes.
2. `app/(protected)/layout.tsx` loads the profile again (defense in depth).
3. Mutations go through Server Actions when possible (not raw browser Supabase for critical writes).
4. Actions re-check auth, validate input, then write via the user’s session (RLS still applies).

---

## Core modules and routes

| Module | Routes | Notes |
|---|---|---|
| Login | `/login` | Email/password Supabase Auth |
| Dashboard | `/dashboard` | Progress KPIs for **active** campaigns |
| Pacing | `/pacing`, `/pacing/ittt-july`, `/pacing/newcomer-july`, `/pacing/partservice`, `/pacing/[viewSlug]/[tacticSlug]` | Sheets → DB sync |
| Tracker | `/tracker`, `/campaigns/[id]/tracker` | Kanban statuses |
| Timeline | `/timeline` | Read-only report generator |
| Campaign Status | `/campaign-status` | Client spreadsheet from Tracker + Excel export |
| Campaign Builder | `/campaign-builder`, `/campaign-builder/[campaignId]` | Templates + generate. Campaign workspace: Regular (default) or Festive / Cultural on the same URL |
| Campaign Types | `/campaign-types`, `/campaign-types/[id]` | Type library / template editor |
| Nameplates | `/campaign-builder/nameplates` | Global nameplate library + **Nameplate Groups** (org/filter layer) |
| Settings | `/settings` | Admin config hub — subsections per product area |
| Home | `/` | Redirects into app shell / dashboard |

---

## Server Actions map

| File | Auth | Main exports |
|---|---|---|
| `app/(protected)/campaigns/actions.ts` | mostly `requireAdmin` | `createCampaign`, `generateCampaignStructures`, `saveCampaignReportingStream`, nameplate/language helpers, deletes |
| `app/(protected)/campaign-builder/nameplates/actions.ts` | `requireAdmin` | Nameplate group CRUD + memberships |
| `app/(protected)/campaign-types/actions.ts` | `requireAdmin` | CRUD types + `saveCampaignTypeTemplate` + `setCampaignTypeNameplateGroups` |
| `app/(protected)/tracker/actions.ts` | `requireUser` / `requireAdmin` for campaign status | `updateTrackerItemStatuses`, `updateTrackerGoLiveDates`, `updateCampaignStatus` |
| `app/(protected)/timeline/actions.ts` | authenticated session | `generateTimeline` (loads saved Tactic Summary / manual tactics / order); `saveTimelineTacticSummaries` |
| `app/(protected)/campaign-status/actions.ts` | `requireUser` (sheet data sync) / `requireAdmin` (create + structure) | `loadCampaignStatusSheet`, `exportCampaignStatusExcel` (read-only), `createCampaignStatusSheet`, `syncCampaignStatusSheet`, `getCampaignStatusSyncState`, `getCampaignStatusStructureDiff`, `applyCampaignStatusStructureSync` |
| `app/(protected)/settings/actions.ts` | `requireAdmin` | `setPacingViewLabel`, `setPacingViewShowPacing`, `setCampaignIncludeTacticSummary`, `setCampaignIncludeEvergreen` |
| `app/(protected)/pacing/actions.ts` | `requireUser` for sync; `requireAdmin` for connection validate | `syncPacingView`, overview/detail loaders |

---

## Validation & errors

- **Validation:** `lib/validation/primitives.ts` + `lib/validation/domain.ts` — server is source of truth.
- **Action results:** `{ ok: true } | { ok: false, error: string }` — user-safe messages only.
- **Helpers:** `lib/errors/action-result.ts`, `lib/errors/map-db-error.ts`
- **Logging:** `lib/logging/server-log.ts` — structured JSON to stdout (no vendor yet)
- Details: [validation.md](./validation.md), [knowledge/logging.md](./knowledge/logging.md)

---

## Critical business rules (do not break)

1. **Progress = live / total** — `approval_pending` is **not** done.
2. **Timeline never writes** tracker/history tables.
3. **History rows** are written by a **Postgres trigger** on status change — app code must not insert history for normal updates.
4. **Pacing rollups are weighted** (`SUM(spent) / SUM(expected)`), never average of row %.
5. **Archived campaigns** → Tracker read-only; cannot generate structures.
6. **Dashboard** only includes campaigns with `status = active` (and active campaign type when applicable).
7. **Campaign status values:** `active` | `locked` (shown as Inactive) | `archived`.
8. **Tracker status values (DB CHECK):** `pending` | `approval_pending` | `live`.
9. Server Actions always re-verify auth — UI hiding is not security.

Full list: [business-rules.md](./business-rules.md)

---

## Database (high level)

Canonical schema: `supabase/schema.sql`  
Migrations (manual apply in SQL Editor): `supabase/migrations/*.sql`

Important recent integrity controls:

| Control | Purpose |
|---|---|
| Trigger `trg_prevent_profile_role_change_from_app` | Block role self-escalation from app sessions |
| CHECK `campaign_tracker_items_status_check` | Only allow valid tracker statuses |
| Unique names | campaigns, languages, nameplates, campaign types, nameplate groups |
| Table `campaign_status_sheets` | Per-campaign Google Sheet mapping + sync state (additive; unique `campaign_id`) |
| Tables `nameplate_groups`, `nameplate_group_members`, `campaign_type_nameplate_groups` | Org/filter layer for Builder nameplate selection; not part of operational structure |
| Tables `campaign_reporting_streams` + language/region/tactic/nameplate junctions | Timeline festive/cultural reporting streams; not Tracker data |

See [database.md](./database.md) and [supabase.md](./supabase.md).

---

## Security posture (summary)

| Area | Status |
|---|---|
| Next.js patched | 16.2.12 |
| Security headers + CSP | `next.config.ts` |
| Prod `npm audit --omit=dev` | 0 (via `gaxios` override) |
| Server validation on major writes | Yes |
| Role column locked from app | Yes (DB trigger) |
| Operational access for all signed-in users | Intentional |
| Full RLS on every table | Partial — app-layer checks matter |

Details: [security.md](./security.md)

---

## Folder responsibilities

| Path | Role |
|---|---|
| `app/` | Routes, layouts, Server Actions |
| `components/` | UI + module workspaces |
| `lib/` | Business logic (no React in most files) |
| `lib/validation/` | Shared validators |
| `lib/errors/`, `lib/logging/` | Safe errors + structured logs |
| `lib/pacing/`, `lib/pacing-sync/` | Pacing math + Sheets sync |
| `lib/supabase/` | Browser/server clients + session proxy helper |
| `types/database.ts` | Domain + generated-ish DB types |
| `supabase/` | Schema + SQL migrations (manual) |
| `docs/` | Living documentation |
| `secrets/` | Local Google SA JSON (**gitignored**) |

---

## Common workflows

### Create campaign
`CampaignForm` → Server Action `createCampaign` → optional copy of structures/tracker/template seed → open Builder.

### Festive / Cultural Ads
Campaign workspace only (`/campaign-builder/[campaignId]`). Regular | Festive / Cultural filter buttons switch sections on that same URL (Regular is default). Admin saves a reporting stream (`saveCampaignReportingStream`): enable, user-entered name, required languages, optional regions/tactics/nameplates (empty = all for those three). Does not create Tracker items or change Generate structures. Copy-from does not copy the stream. Type-wide Timeline generate ignores streams.

### Nameplate Groups
Nameplate Groups organize the global library so Campaign Builder does not show one giant list. **Nameplate** remains the operational entity (`nameplate_id` on structures, tracker, status, timeline). **Group** is membership metadata only — a selection/filtering layer, not a structure level (`Region → Sub-region → Tactic → Nameplate → Language`). **Campaign Type → Groups** filters which groups Builder shows. A type with **no groups linked** still presents **all library groups** (plus Unassigned) as collapsible lists so every nameplate stays selectable. Dual-list chips appear only if the library has no groups. Unassigned is hidden once the type has linked groups. Nameplates already on a campaign stay visible when editing even if they left a group. Changing groups never rewrites existing campaigns. Admin-only: create/rename/delete groups, memberships, and type links (`requireAdmin()`).

### Update tracker
Drag in UI accumulates in-memory across region/tactic/campaign switches → Save confirmation summary → `updateTrackerItemStatuses` (sets/clears `go_live_date` when entering/leaving live). Leaving Tracker (not in-module navigation) warns about unsaved changes.

### Campaign Status
Select campaign → sheet pivots Tracker items into Language × Nameplate grids (tactic tabs). **Read-only** — change dates/status in Tracker. Export Excel → ExcelJS workbook for clients. No duplicate structure tables — see [campaign-status.md](./campaign-status.md).

**Live Google Sheets sync (output only):** the service account creates and owns one client sheet per campaign (title `[TDA] Toyota - {name} | Media - Ads Trafficking Status`), mapped in `campaign_status_sheets` (`campaign_id ↔ spreadsheet_id`). Tracker saves best-effort push status/dates in one batched call; a Sheets failure never rolls back the Tracker. Structure drift (vs stored `structure_signature`) surfaces a non-destructive mismatch review before any structural write. Create + structure sync are admin; data sync is `requireUser`. Gated by `CAMPAIGN_STATUS_SYNC_ENABLED`; needs Sheets + Drive (`drive.file`) scopes. Google Sheets is **never** a source of truth.

**Summary tab (first worksheet):** another projection of Tracker data — no separate table, no stored dates. One row per tactic (`S. No. | Tactics | Assets In-market Timeline`) in the existing tactic order. Display is labeled `Display Banners (Offer)` in Summary only (the tactic tab stays `Offer Display Banners`); other tactics reuse the existing client-facing tab label. `Summary Date(tactic) = MIN(go_live_date)` over all **Live** Tracker items in that tactic (across all regions/sub-regions/nameplates/languages); `Pending` when none are live. Recomputed in the same batch as every data sync (`lib/campaign-status/summary.ts`), created at index 0, reused (never duplicated), and excluded from the structure signature/diff. ITTT/GIAG/Newcomer campaigns also get a **manual** first `Display Banners (Evergreen)` row: defaults to the 1st of the campaign month, has a calendar picker, and the sync **preserves client edits** (only writes the default when the cell is empty). **Date pickers:** Live cells are real dates with a calendar picker; Pending cells show plain "Pending" text with no date validation (a date rule flags "Pending" as invalid) — go-live dates are set in Tracker.

### Timeline
Pick filters → `generateTimeline` → builds report in memory from **current live** items + go-live dates (not a mutation). Optional **Tactic Summary**, **Trafficking Status**, and **Evergreen** when enabled per campaign in Settings. With Festive/Cultural on, order is Regular Tactic Summary → Festive Tactic Summary → Trafficking Status → Evergreen → then each tactic as Regular then Festive (DemandGen Regular, DemandGen Festive, Social Regular, Social Festive, …). Festive Social is Animated only (not Story/Reels). Same status engine; Festive language labels stay explicit (no All Lang collapse). Default templates from campaign month. **Edit mode** can add/remove/reorder on the in-memory `TimelineReport`. **Update Changes** persists Regular and Festive Tactic Summary lines (`campaign_timeline_tactic_summaries`), including line order; manually added tactics and the tactic-section order (`campaign_timeline_manual_edits`). Filled summary lines are validated for dates, weekdays, spacing, and spelling before save. Generated Tracker tactic *content*, Evergreen text, and Trafficking Status stay rebuilt from Tracker/settings except for saved order. Copy uses the current edited report. Never written to Tracker. Copy-from does not copy saved Timeline edits.

### Pacing sync
Any authenticated user → `syncPacingView` when live sync enabled → reads Sheets → upserts pacing tables. ITTT non-Display rows match the current Eastern Canada month (`{Mon}_Base_*`); Display stays JanDec.

### Settings
Admin hub at `/settings` with subsections (Campaign Pacing, Campaign Timeline, …). Campaign Pacing: edit `pacing_views.label` and toggle `show_pacing`. Campaign Timeline: toggle `campaigns.include_tactic_summary` and `campaigns.include_evergreen` per campaign (by campaign ID). See [settings.md](./settings.md).

---

## Known technical debt

- Legacy unused `StructureBuilderForm` still has client-side inserts if revived
- History DELETE policy exists for admin cascades (not fully append-only)
- CSP still allows `'unsafe-inline'` / `'unsafe-eval'` (Next hydration practicality)
- Some docs historically claimed “sync is admin-only” — **incorrect**; code uses `requireUser()`
- Lint: known `react-hooks/set-state-in-effect` warnings in places
- Manual SQL apply (no automated migration runner in CI)

---

## Documentation map

Start: [README.md](./README.md) → [getting-started.md](./getting-started.md)

| Need | Read |
|---|---|
| Architecture | [architecture.md](./architecture.md) |
| Developer how-to | [developer-guide.md](./developer-guide.md) |
| Non-technical users | [user-guide.md](./user-guide.md) |
| Database | [database.md](./database.md) |
| Security | [security.md](./security.md) |
| Feature modules | [campaign-builder.md](./campaign-builder.md), [tracker.md](./tracker.md), [timeline.md](./timeline.md), [pacing.md](./pacing.md), [dashboard.md](./dashboard.md) |
| Release / rollback | [release-process.md](./release-process.md) |
| Business rules | [business-rules.md](./business-rules.md) |

### Maintenance rule

When you ship a meaningful change, update **this file** and the module doc in the same PR. Docs must match code.

---

## AI assistants

1. Read **this file** first.
2. Read [business-rules.md](./business-rules.md) before changing tracker/timeline/pacing math.
3. Follow [coding-standards.md](./coding-standards.md) and [PROJECT_RULES.md](../PROJECT_RULES.md).
4. Never invent features that are not in the codebase.
5. Prefer Server Actions + `lib/validation` for new writes.
