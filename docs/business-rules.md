# Business Rules

This document captures every implemented business rule in Work Tracker. These encode real requirements from Toyota Canada's marketing operations team. **Do not change without explicit approval.**

---

## Authentication & Authorization

| Rule | Implementation |
|---|---|
| All routes except `/login` and `/auth/*` require authentication | `proxy.ts` redirects unauthenticated users |
| Two roles: `admin` and `team` | `profiles.role` enum |
| **Operational access:** any authenticated user may update tracker items and sync pacing | Intentional product decision — `requireUser()` |
| Admin-gated: build/generate structures, edit campaign types/templates, delete campaigns/nameplates, change campaign Active/Inactive/Archived, validate Sheets connection | `requireAdmin()` in those Server Actions |
| `profiles.role` cannot be changed from an application session | DB trigger + column grants; change roles in SQL Editor |
| Server always re-verifies role/session | `lib/auth.ts` — UI gating is not security |

---

## Campaign Types & Regions

### Region hierarchy (Campaign Builder / Tracker / Timeline)

Regions are defined per campaign type in `campaign_type_regions`:

| Parent | Leaf regions | Rule |
|---|---|---|
| **CEN** | OTDA, SWOTDA, NOTDA | Timeline: `separate` — each shown as "CEN (OTDA)" |
| **PAC** | VTDA, BCITDA | Timeline: `combined` — shown as "PAC (VTDA & BCITDA)" |
| **PRA** | AB, MB, SK | Timeline: `combined` — shown as "PRA (AB & MB & SK)" |
| **Standalone** | ATL, QUB | Timeline: `standalone` — shown as "ATL" |

Timeline region rules are hardcoded in `TIMELINE_REGION_RULES` in `lib/timeline.ts`:

```typescript
PRA: "combined"
PAC: "combined"
CEN: "separate"
```

### Region storage

- Regions in structures are **plain text** (`campaign_structures.region_name`) — no FK to `regions` table
- Parent grouping comes from `campaign_type_regions.parent_region_name`
- Pacing uses a **separate** reporting region list — see Pacing section below

### ITTT region defaults (in-code fallback)

When DB has no template rows, `lib/campaign-templates.ts` provides ITTT defaults with language codes per region (CHS, CHT, FIL, HIN, PUN, ARB, SPN, FRE).

---

## Campaign Builder & Structure Generation

### Template resolution

1. Look up `campaign_types` by name
2. If region rows exist in DB → use DB template (`source: "db"`)
3. Else fall back to `CAMPAIGN_TEMPLATES` in code (`source: "fallback"`)
4. New campaign types must be configured in DB — do not add new in-code templates

### Tactic enablement

A tactic is **enabled** if ≥1 nameplate is assigned in any region+variant combination. Disabled tactics:
- Show dashed border + "off" badge in Builder
- Are excluded from `generateCampaignStructures()` automatically
- No manual enable/disable toggle exists

### Variant rules (Social only)

| Tactic | Variants |
|---|---|
| Display, Demand Gen, YouTube, 3P Tags | `Regular` only |
| Social | `Regular`, `Animated`, `Video`, `Carousel` |

Composite map key: `variantKey(tacticId, variant)` = `"tacticId::variant"`

### Generation behavior

`generateCampaignStructures(campaignId, nodes)`:

1. Only **active** campaigns can be generated
2. Nodes with zero nameplates are skipped
3. Upserts `campaign_structures` on unique `(campaign_id, tactic_id, region_name, variant)`
4. Syncs languages, nameplates, and tracker items per structure via `syncCampaignStructureChildren()`
5. **Prunes** structures not in the desired set via `pruneCampaignStructuresNotInDesiredSet()` — obsolete structures and their tracker items are deleted

Tracker items are created as one row per `(nameplate × language)` per structure, all starting at `status = 'pending'`.

### Nameplate Groups

- **Nameplate** = campaign entity (`nameplate_id` everywhere).
- **Nameplate Group** = org/filter layer only (not a Tracker/Status/Timeline dimension).
- **Campaign Type → Groups** = which nameplate groups Campaign Builder presents (collapsible checkbox lists).
- Type with no groups configured → show all library groups plus Unassigned (do not hide the catalog). Dual-list chips only if the library has no groups.
- Type with groups configured → do not show Unassigned nameplates in Builder.
- A nameplate in multiple groups is still one `nameplate_id` in the Builder selection.
- Group membership changes do not rewrite existing campaigns, templates, or tracker items.
- Deleting a group does not delete nameplates.
- Removing a nameplate from a group is not nameplate deletion.
- Group create/rename/delete, membership, and type links are `requireAdmin()`.

---

## Work Tracker Status Model

### Status values

| Status | Meaning | Counted as done? |
|---|---|---|
| `pending` | Not started | No |
| `approval_pending` | Submitted for client review (Social only) | No |
| `live` | In-market / complete | Yes |

### Progress formula

```
progress = live / total
```

`approval_pending` is **never** counted as done. This applies to Tracker progress bars, Dashboard completion metrics, and Timeline coverage.

### Status transitions

| Tactic | Flow |
|---|---|
| Social | `pending → approval_pending → live` |
| All others | `pending → live` |

The Approval Pending column is only rendered when the selected tactic is Social.

### History recording

- Every status change fires `log_tracker_status_change` Postgres trigger
- Application code **never** writes to `campaign_tracker_history`
- History is immutable — no updates or deletes

### Tracker navigation

`/tracker` resolves to the latest campaign that has tracker items (not just the newest empty campaign).

### Tracker unsaved changes

- Status drag-and-drop updates stay in local memory until the user confirms **Save Changes**.
- Switching Region, Sub Region, Tactic, or Campaign inside Tracker does **not** prompt to save/discard.
- Save opens a hierarchical confirmation (status transition → region → tactic → items), then persists one batch via `updateTrackerItemStatuses`.
- Leaving Tracker (Dashboard, other modules, refresh, tab close) warns about unsaved changes. Confirming leave discards pending overrides.

---

## Campaign Status

- Projection over `campaign_tracker_items` — **no separate structure or date override tables**.
- Structure always comes from Campaign Builder generate/copy.
- Cell colors are derived from `go_live_date` day-of-month (1–12 green, 13–16 yellow, 17–19 orange, 20–31 red, else grey Pending).
- Campaign Status is **read-only** on the page — dates/status are changed only in Tracker.
- Region grouping for block titles: PRA combined; PAC and CEN separate leaves; ATL standalone (sheet layout — PAC differs from Timeline combined headings).
- Excel export must keep the same tabs, grids, colors, and legend for client delivery.

### Live Google Sheets sync (output only)

- Google Sheets is a **synchronized client-facing OUTPUT, never a source of truth**. Source-of-truth model: Campaign Builder = structure, Tracker = status/dates, Campaign Status = projection, Google Sheet = synced copy.
- **One sheet per campaign**, identified by `campaign_status_sheets.spreadsheet_id` — never searched by name, never duplicated. Title is generated from the campaign name: `[TDA] Toyota - {name} | Media - Ads Trafficking Status`.
- The **service account owns** each sheet; all Google calls are server-side only. Users cannot supply arbitrary spreadsheet IDs.
- **Tracker save never rolls back on a Sheets failure.** Sync is best-effort and independent; failures are recorded and retried via `Retry Sync`.
- Data sync writes **only the app-owned status cells** (value + color) plus the app-owned `Summary` tab in a **single batched** call — it does not rebuild the sheet or touch client-entered cells.
- The **first tab is `Summary`** — a projection, not stored data. One row per tactic (`S. No. | Tactics | Assets In-market Timeline`) in the existing tactic order. Display is labeled `Display Banners (Offer)` in Summary only (the tactic tab stays `Offer Display Banners`). Other tactics keep the existing client-facing label. **Summary Date(tactic) = MIN(go_live_date) over all Live Tracker items in that tactic** (all regions/sub-regions/nameplates/languages); `Pending` when none are live. Recalculated from current Tracker data on every sync (recovers earlier dates, and falls back to the next-earliest live date when the earliest item returns to Pending). Created once at position 0, reused, never duplicated; does not change the structure signature or existing tactic tabs.
- **Evergreen (manual, ITTT / GIAG / Newcomer only):** these campaigns get a first `Display Banners (Evergreen)` summary row that is **client-maintained, not derived from Tracker**. It defaults to the **1st of the campaign month** and has a calendar date picker. The sync **preserves manual edits** — it only writes the default when the cell is empty and never overwrites a client-entered date. Eligibility comes from the campaign type/name (not the Timeline Evergreen toggle).
- **Date pickers on cells:** Live cells are real dates with a calendar picker. Pending cells show plain `Pending` text with no date validation (a date rule would flag `Pending` as an invalid date); go-live dates are set in Tracker, the source of truth.
- Structure changes are **non-destructive**: drift vs stored `structure_signature` is shown as a reviewable mismatch (missing/unexpected); an explicit admin `Sync Structure` only adds/refreshes the app grid and never deletes unexpected worksheets or client data.
- Authorization: create sheet + structure sync = `requireAdmin`; data-only status sync = `requireUser`. Gated by `CAMPAIGN_STATUS_SYNC_ENABLED`.
- Excel export is preserved and unaffected.

---

## Campaign Timeline

### Read-only guarantee

`generateTimeline()` reads data only. It never mutates any table. The in-UI editor modifies an in-memory report.

### Tactic Summary (Settings → Campaign Timeline)

- Stored flag: `campaigns.include_tactic_summary` per campaign ID (default OFF).
- When ON at **Generate** time for an **explicitly selected campaign**, server prepends a Tactic Summary **tactic** first in `TimelineReport.tactics` and sets `TimelineReport.traffickingStatus` (separate block — not a tactic or region).
- Templates by `campaigns.campaign_type`: **ITTT / GIAG** (7 tactic lines) or **Newcomer** (4 tactic lines). Unsupported types → no section generated.
- Month/year/first-day/weekday on the Evergreen Display Banners line use campaign dates (same resolver as Evergreen).
- **Trafficking Status** lives on `TimelineReport.traffickingStatus` — editable free-form text only. Not a `TacticReport`, not a region block. No Google Sheet URL generation, storage, or validation. Users paste links manually after generation.
- Filled Regular and Festive Tactic Summary lines use the same date, weekday, spacing, and spelling checks as Timeline Edit. Empty summary status text is still skipped. Trafficking Status is never validated. Update Changes is blocked until summary issues are fixed.
- If nothing is live, optional prepended sections (Summary and/or Evergreen) still return a report.
- New campaigns default OFF; copy-from does **not** copy the setting.
- After Generate, Edit mode may add/remove/reorder Summary items and Trafficking Status. **Update Changes** persists Regular and Festive Tactic Summary lines and their order (`campaign_timeline_tactic_summaries`), plus manually added tactics and tactic-section order (`campaign_timeline_manual_edits`). Generate reloads those. Tracker-generated tactic content is still rebuilt from live items. Trafficking Status stays in-memory. Tracker is never written. Copy-from does not copy these saved edits.

### Festive / Cultural reporting (Campaign Builder)

- Stored on `campaign_reporting_streams` (plus language/region/tactic/nameplate junctions). Not Tracker data. Not Nameplate Groups.
- Enabled stream requires a user-entered name and **at least one language**. Empty region / tactic / nameplate junctions mean all of that dimension.
- Timeline **partitions**: items matching the stream appear only in the Festive report. Regular is the complement. Same `buildTimelineReport` / coverage / heading-status helpers; Festive omits `configuredLangsByKey` so languages stay explicit.
- Festive **Social** includes the **Animated** variant only (not Story/Reels or other Social variants). Festive Tactic Summary labels that line `Social Animated`. Regular Social is unchanged.
- Report order when Festive is on: Regular Tactic Summary → Festive Tactic Summary → Trafficking Status → Evergreen → each tactic Regular then Festive.
- Evergreen and Trafficking Status stay Regular / Settings-only. Copy-from does not copy streams. Type-wide generate does not apply streams.
- Campaign Status / Google Sheets are unchanged.

### Evergreen (Settings → Campaign Timeline)

- Stored flag: `campaigns.include_evergreen` per campaign ID (default OFF).
- When ON at **Generate** time for an **explicitly selected campaign**, server prepends an Evergreen **tactic** after Tactic Summary / Trafficking Status (and after Festive Tactic Summary when that stream is on), or first when those sections are off.
- If nothing is live for that campaign, Evergreen-only report is returned (no error).
- Not generated for type-wide / multi-campaign generates (no `campaignId`, or multiple campaigns in scope).
- Month/year for “Live from {Month} 1 ({Weekday})” uses campaign `start_date` / `end_date` first; campaign name is fallback only.
- **Evergreen region template** is selected from the campaign type template in `campaign_type_regions`: types **without ATL** (e.g. Newcomer / `NEWCOMER JUNE`) get 5 Evergreen rows; types **with ATL** get 6. Uses `campaigns.campaign_type`, never campaign name.
- User edits Evergreen in the Timeline preview — no DB persistence for generated content.
- New campaigns default OFF; copy-from does **not** copy the Evergreen setting.
- Regenerating replaces the whole report (no duplicate Evergreen sections).
- Edit mode may add/remove/reorder Evergreen and other tactic sections (title, region lines, nameplate rows) in memory only.

### Event source

Timeline Generate reads **current** `campaign_tracker_items` with `status = live` and a `go_live_date` (not `campaign_tracker_history`). Optional date filters apply to those go-live dates. The in-UI editor then mutates only the in-memory `TimelineReport`.

### Timezone

All dates use **Eastern Canada** (`America/Toronto`) via `CAMPAIGN_TZ` constant.

### Grouping hierarchy

```
Tactic → Region heading → Nameplate rows → Language codes
```

One report section per tactic. Title format:

```
[TDA] Toyota - {Campaign Label} - {Tactic Label} - Regular MC Assets In-market Status:
```

Tactic label mapping: Display → "Offer Display Banners", Demand Gen → "DemandGen", YouTube → "Digital Videos".

### Region heading rules

| Rule | Heading format | Example |
|---|---|---|
| `combined` | `{parent} ({leaf1} & {leaf2})` | PAC (VTDA & BCITDA) |
| `separate` | `{parent} ({leaf})` | CEN (OTDA) |
| `standalone` | `{leaf}` | ATL |

Sub-regions with identical row signatures under a combined parent share one heading block.

### Date labels

| Condition | Label |
|---|---|
| All items in heading scope are live, same date | `Fully live by Jun 15 (Wed)` |
| Partially live or multiple dates | `Jun 15 (Wed) onwards` |

Date format: `Mon DD (Weekday)` — e.g. `Jun 12 (Fri)`.

### Language formatting

- Canonical order: CHS, CHT, FIL, HIN, PUN, SPN, ARB, FRS (defined in `TIMELINE_LANGUAGE_ORDER`)
- Comma-separated, never Oxford-comma with "&" for languages
- When all configured languages for a nameplate go live on the same date → `All Lang`

### Nameplate formatting

- Audience suffix stripped: `Tacoma [FamilyBuilders]` → `Tacoma`
- Oxford-style join for combined nameplates: `A & B` or `A, B & C`
- Ordered by Campaign Builder nameplate sequence per structure

### Coverage logic

For each (tactic, region leaf):
- `total` = all tracker items in that scope
- `reached` = items with `status = live`
- `fullyReached` = `reached >= total` (drives "Fully live by" vs "onwards")

### Campaign year in title

If campaign name lacks a 4-digit year, the engine appends the year from campaign dates or earliest live event.

---

## Dashboard

### Scope

- Default scope: all active campaigns (`OVERALL = "__ALL__"`)
- Filter by campaign type name

### Status normalization

| DB status | Dashboard status |
|---|---|
| `live` | `live` (completed) |
| `approval_pending` | `approval` (pending creative work) |
| `pending` | `pending` (pending creative work) |

### Completion metrics

Donut charts and completion % use `live / total` only.

### Pending Creative Requirements

Includes all non-live items (both `pending` and `approval_pending`).

### Daily Go-Live Trend

Counts history events where `new_status = 'live'`, grouped by Eastern Canada day.

---

## Campaign Pacing

### UI visibility (Settings)

- Column: `pacing_views.show_pacing` (default `true`)
- Display name: `pacing_views.label` — editable in **Settings → Campaign Pacing**
- Admin toggles in **Settings → Campaign Pacing**
- When `false`: Dashboard keeps an empty placeholder card (same container count); Campaign Pacing nav/pages hide the view
- Direct URLs to a hidden view redirect to `/pacing`
- Sync continues regardless of `show_pacing` (uses `active` only)
- Do **not** auto-hide views based on Builder campaign Active/Inactive status

### Scope (Phase 1)

- Views: **ITTT July**, **Newcomer July**, **P&S** (`pacing_views`)
- Four tactic worksheets: Display, Demand Gen, Social, YouTube

### Import filtering (ITTT)

Rows must match worksheet-specific name patterns. Display is year-round. Other ITTT tactics use the **current Eastern Canada month** (`America/Toronto`) at sync time — never a hardcoded month.

| Worksheet | Required pattern in campaign name |
|---|---|
| Display | `JanDec_Base_Display` |
| Demand Gen | `{Mon}_Base_DemandGen` (e.g. `Aug_Base_DemandGen` in August) |
| Social | `{Mon}_Base_Social` |
| YouTube | `{Mon}_Base_YouTube` |

`{Mon}` is the 3-letter English month from the Canada calendar (`Jul`, `Aug`, `Sep`, …). Flight tokens describe timing — they do **not** determine campaign type. The pacing view determines type.

### Region parsing (pacing)

Region code is parsed from campaign name by longest-match against reporting tokens:

`OTDA, SWOTDA, NOTDA, PRA, VTDA, BCITDA, ATL`

This is **not** the Campaign Builder parent/child hierarchy.

### Reporting regions per tactic

| Tactic | Regions |
|---|---|
| Display, Demand Gen, Social | OTDA, SWOTDA, NOTDA, PRA, VTDA, BCITDA, ATL |
| YouTube | OTDA, SWOTDA, NOTDA, PRA, VTDA, ATL (no BCITDA) |

### YouTube "Not Live" rule

If tactic is YouTube and `Went Live On` is empty:
- `is_live = false`
- `pacing_status = not_live`
- Excluded from KPIs, rollups, and pacing math

### Pacing calculation

```
expectedSpendToDate = budget × (elapsedDays / totalFlightDays)
pacingPct = (amountSpent / expectedSpendToDate) × 100
```

- Flight end derived: `Went Live On + Total Flight (Days) − 1 day`
- "As of" date: Eastern Canada **yesterday** / completed days (`easternPacingAsOfKey()`) — matches Google Sheet
- Elapsed days capped at flight end; zero if before flight start

### Pacing thresholds

| Range | Status | Bar color |
|---|---|---|
| < 90% | Under Pace | `#FCA5A5` (light red) |
| 90% – 100% | On Pace | `#86EFAC` (light green) |
| > 100% | Over Pace | `#93C5FD` (light blue) |
| Not live | Not Live | `#D1D5DB` (grey) |

Constants: `PACING_UNDER_MAX = 90`, `PACING_ON_MAX = 100` in `lib/pacing/status.ts`.

### Weighted rollups

Region and overall pacing **never** average campaign percentages:

```
regionPacingPct = SUM(spent) / SUM(expected) × 100
```

### Sheet columns

**Imported:** Campaign Name, Went Live On, Total Flight (Days), Budget, Amount Spent

**Never imported** (human reference only): Days Completed, Daily Cap, Current Per Day, Pacing (%), Remaining Budget, Total Spend (%), Days Remaining

Work Tracker computes pacing from raw budget/spend/dates — not sheet formulas.

### Sync behavior

1. Upsert active rows by `external_row_key`
2. Deactivate rows no longer in sheet (`is_active = false`)
3. Recompute all `pacing_region_rollups` (full replace)
4. Log run in `pacing_sync_runs`

Live sync requires `PACING_LIVE_SYNC_ENABLED=true` after validation passes.

---

## Global Constants

| Constant | Location | Value |
|---|---|---|
| Tactic display order | `lib/campaign-templates.ts` | Display, Demand Gen, YouTube, Social, 3P Tags |
| Pacing tactic order | `lib/pacing/constants.ts` | Display, Demand Gen, Social, YouTube |
| Eastern timezone | `lib/timeline.ts` | `America/Toronto` |
| Social variants | `lib/variants.ts` | Regular, Animated, Video, Carousel |
| Default variant | `lib/variants.ts` | `Regular` |

---

## Invariants (Must Never Change Without Approval)

1. Progress = `live / total`
2. Tracker history is trigger-only, immutable
3. Timeline is read-only against DB
4. Pacing uses weighted spend/expected — never average percentages
5. Server actions always re-verify auth
6. Schema changes are additive and manually applied
