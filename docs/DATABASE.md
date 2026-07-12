# Database

The canonical schema is `supabase/schema.sql`. All types are mirrored in `types/database.ts`.

> **Schema changes are applied manually** in the Supabase SQL Editor. The file is always additive and idempotent. Never auto-migrate.

**Live project:** `puvkcziwfrulxzugtoys` ("Worktracker")

---

## Schema Evolution Rules

1. Append new SQL blocks at the bottom of `schema.sql`
2. Use `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` for idempotency
3. Provide `DEFAULT` for new NOT NULL columns
4. Never drop tables or columns in production
5. Document drift reconciliations in the LIVE DB DRIFT LOG at the top of `schema.sql`

---

## Table Reference

### Auth

#### `profiles`

**Purpose:** Links 1:1 to Supabase `auth.users`. Role-based access control.

| Column | Type | Business meaning |
|---|---|---|
| `id` | uuid PK, FK → auth.users | Same as auth user ID |
| `full_name` | text | Display name in sidebar |
| `role` | enum `user_role` | `admin` or `team` |
| `created_at` | timestamptz | Account creation |

**Used by:** `lib/auth.ts` on every request. Created manually when provisioning users.

**RLS:** Users can read/update own profile. No public insert (prevents self-assigning admin).

---

### Global Libraries

These are shared across all campaign types. Soft-deleted via `active = false`.

#### `tactics`

| Column | Notes |
|---|---|
| `name` | Display, Demand Gen, YouTube, Social, 3P Tags |
| `active` | Soft delete |

**Business meaning:** Global tactic library. Display order controlled by `TACTIC_DISPLAY_ORDER` in code, not DB sort.

**Used by:** Campaign Builder, Tracker, Dashboard, Timeline, Pacing (tactic FK on pacing rows).

#### `regions`

| Column | Notes |
|---|---|
| `name` | CEN, PAC, PRA, etc. |

**Business meaning:** Reference library only. `campaign_structures.region_name` is plain text — no FK.

#### `languages`

| Column | Notes |
|---|---|
| `code` | ENG, FRE, CHS, CHT, HIN, PUN, FIL, SPN, ARB, etc. |

**Used by:** Structure generation (one tracker item per language), Timeline language ordering.

#### `nameplates`

| Column | Notes |
|---|---|
| `name` | Vehicle model name (Tacoma, Corolla, RAV4, …) |
| `category` | Optional tactic category filter |
| `audience` | Optional audience segment (e.g. FamilyBuilders) |

**Used by:** Builder nameplate selection, Tracker cards, Timeline nameplate grouping.

---

### Campaigns

#### `campaigns`

**Purpose:** A campaign instance belonging to a campaign type.

| Column | Business meaning |
|---|---|
| `name` | Unique display name (e.g. "ITTT July 2026") |
| `campaign_type` | Text name matched to `campaign_types.name` — NOT a FK |
| `start_date`, `end_date` | Campaign flight dates |
| `status` | `active`, `locked`, or `archived` |
| `copied_from_campaign_id` | Self-FK for future copy feature (not implemented) |

**Used by:** All modules. Only `active` campaigns can be generated.

**Created from:** Campaign Builder "Create Campaign" modal.

---

### Campaign Type Templates

#### `campaign_types`

**Purpose:** Admin-defined campaign type definitions (P&S, ITTT, Newcomer).

| Column | Notes |
|---|---|
| `name` | Unique type name |
| `active` | Soft delete |

#### `campaign_type_regions`

**Purpose:** Region/sub-region hierarchy for a campaign type.

| Column | Business meaning |
|---|---|
| `region_name` | Leaf region (OTDA, VTDA, ATL, …) |
| `parent_region_name` | Group label (CEN, PAC, PRA) or null for standalone |
| `sort_order` | Display order in Builder sidebar |

**Unique:** `(campaign_type_id, region_name)`

**Example ITTT hierarchy:**
- CEN → OTDA, SWOTDA, NOTDA
- PAC → VTDA, BCITDA
- PRA → AB, MB, SK
- Standalone → ATL, QUB

#### `campaign_type_region_languages`

**Purpose:** Default languages per region in the template.

**Replaced on save:** All rows for a region deleted, then re-inserted.

#### `campaign_type_region_tactic_nameplates`

**Purpose:** Default nameplates per (region, tactic, variant).

| Column | Notes |
|---|---|
| `variant` | `Regular` (default), or Social variants: Animated, Video, Carousel |

**Unique:** `(campaign_type_region_id, tactic_id, variant, nameplate_id)`

**Replaced on save:** Scoped delete per (region, tactic, variant), then re-insert.

---

### Generated Structures

#### `campaign_structures`

**Purpose:** One row per unique `(campaign, tactic, region, variant)`. Created by `generateCampaignStructures()`.

| Column | Business meaning |
|---|---|
| `campaign_id` | FK → campaigns |
| `tactic_id` | FK → tactics |
| `region_name` | Plain text region (no FK) |
| `variant` | Creative sub-type (Regular for non-Social) |

**Unique index:** `uq_campaign_structure_variant` on `(campaign_id, tactic_id, region_name, variant)`

**Dependencies:** Requires active campaign. Pruned when removed from builder config.

#### `campaign_structure_languages`

Languages active for a structure. Synced additively per generation.

#### `campaign_structure_nameplates`

Nameplates active for a structure. Order preserved for Timeline nameplate sorting.

---

### Runtime Tracker

#### `campaign_tracker_items`

**Purpose:** One execution-state row per `(campaign_structure, nameplate, language)`.

| Column | Business meaning |
|---|---|
| `campaign_id` | Denormalized for convenience queries |
| `campaign_structure_id` | FK → campaign_structures |
| `nameplate_id`, `language_id` | FK → libraries |
| `status` | `pending`, `approval_pending`, or `live` |
| `go_live_date` | Optional explicit go-live date |
| `updated_at` | Auto-set by `set_updated_at` trigger |

**Unique:** `(campaign_structure_id, nameplate_id, language_id)`

**Progress formula:** `live / total` — approval_pending is NOT done.

#### `campaign_tracker_history`

**Purpose:** Immutable append-only event log. **Only written by Postgres trigger.**

| Column | Business meaning |
|---|---|
| `tracker_item_id` | Which item changed |
| `old_status`, `new_status` | Transition |
| `changed_by` | auth.users.id of actor |
| `created_at` | Exact timestamp |

**Used by:** Timeline (primary source), Dashboard Daily Go-Live Trend.

**Trigger:** `log_tracker_status_change` fires `AFTER UPDATE OF status` on `campaign_tracker_items`.

---

### Pacing Module

#### `pacing_views`

**Purpose:** Landing page tabs for pacing (ITTT July, future Newcomer).

| Column | Notes |
|---|---|
| `slug` | URL slug (e.g. `ittt-july`) |
| `label` | Display name |
| `campaign_type` | Associated campaign type (e.g. `ITTT`) |

**Seeded:** `ittt-july` / "ITTT July" / `ITTT`

#### `pacing_campaign_rows`

**Purpose:** One row per Google Sheet campaign row (raw + computed).

| Column | Business meaning |
|---|---|
| `external_row_key` | Unique: `{spreadsheetId}:{sheetName}:{rowNumber}` |
| `campaign_name_raw` | Original sheet campaign name |
| `campaign_type` | From pacing view metadata |
| `region_code` | Parsed reporting token (OTDA, VTDA, …) |
| `budget`, `amount_spent` | Financial data from sheet |
| `flight_start`, `flight_end` | Flight dates (end derived if not in sheet) |
| `pacing_pct`, `pacing_status` | Computed by Work Tracker engine |
| `is_active` | false when row removed from sheet |
| `is_live` | false for pre-launch YouTube (no Went Live On) |
| `raw_payload` | Full row JSON for audit |

**Indexes:** `(pacing_view_id, tactic_id)` and `(pacing_view_id, tactic_id, region_code)` where `is_active = true`.

#### `pacing_region_rollups`

**Purpose:** Precomputed per (view, tactic, region) aggregates.

| Column | Business meaning |
|---|---|
| `total_budget`, `total_spent`, `total_expected` | Summed from eligible campaigns |
| `pacing_pct` | `total_spent / total_expected × 100` |
| `under_count`, `on_count`, `over_count` | Campaign-level status counts |
| `sort_order` | Region display order |

**Unique:** `(pacing_view_id, tactic_id, region_code)`

**Recomputed:** Full delete + insert on each sync.

#### `pacing_sync_runs`

**Purpose:** Audit log for sync operations.

| Column | Notes |
|---|---|
| `status` | `running`, `success`, `error` |
| `rows_upserted`, `rows_deactivated` | Counts |
| `warnings` | JSON array of non-fatal issues |
| `error_message` | Fatal error text |

---

## Relationships Diagram

```mermaid
erDiagram
    profiles ||--|| auth_users : "id"
    campaigns ||--o{ campaign_structures : "campaign_id"
    campaign_structures ||--o{ campaign_tracker_items : "campaign_structure_id"
    campaign_tracker_items ||--o{ campaign_tracker_history : "tracker_item_id"
    campaign_types ||--o{ campaign_type_regions : "campaign_type_id"
    campaign_type_regions ||--o{ campaign_type_region_languages : "region_id"
    campaign_type_regions ||--o{ campaign_type_region_tactic_nameplates : "region_id"
    tactics ||--o{ campaign_structures : "tactic_id"
    nameplates ||--o{ campaign_tracker_items : "nameplate_id"
    languages ||--o{ campaign_tracker_items : "language_id"
    pacing_views ||--o{ pacing_campaign_rows : "pacing_view_id"
    pacing_views ||--o{ pacing_region_rollups : "pacing_view_id"
    tactics ||--o{ pacing_campaign_rows : "tactic_id"
```

---

## Postgres Triggers

| Trigger | Table | Behavior |
|---|---|---|
| `set_updated_at` | `campaign_tracker_items` | Sets `updated_at = NOW()` on update |
| `log_tracker_status_change` | `campaign_tracker_items` | Inserts history row when `status` changes |

---

## RLS Summary

| Tables | Policy |
|---|---|
| `profiles` | Own profile read/update |
| Part 2 libraries + campaigns | Authenticated read; campaigns allow insert |
| Campaign type templates | Authenticated read |
| Tracker tables | Authenticated read + write (app-layer auth enforced) |
| Pacing tables | Authenticated read; admin manage |

Full RLS hardening beyond pacing admin policies is planned but not complete. Application-layer `requireAdmin()` is the primary enforcement today.

---

## What Creates What

| Action | Tables written |
|---|---|
| Create campaign | `campaigns` |
| Save template | `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` |
| Generate structure | `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates`, `campaign_tracker_items` |
| Tracker status change | `campaign_tracker_items` (+ trigger → `campaign_tracker_history`) |
| Pacing sync | `pacing_campaign_rows`, `pacing_region_rollups`, `pacing_sync_runs` |
