# Database

All types are defined in `types/database.ts`. The full schema is in `supabase/schema.sql`.

> **Schema changes must be applied manually** in the Supabase SQL editor. The `schema.sql` file is always additive and idempotent — safe to re-run.

---

## Table Categories

| Category | Tables |
|---|---|
| **Auth** | `profiles` |
| **Global Library** | `tactics`, `regions`, `languages`, `nameplates` |
| **Campaign** | `campaigns` |
| **Campaign Type Templates** | `campaign_types`, `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates` |
| **Generated Structures** | `campaign_structures`, `campaign_structure_languages`, `campaign_structure_nameplates` |
| **Runtime Tracker** | `campaign_tracker_items`, `campaign_tracker_history` |

---

## Table Reference

### `profiles`

Links 1:1 to Supabase `auth.users`. Created manually alongside the auth user.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | FK → auth.users.id |
| `full_name` | text nullable | Display name |
| `role` | enum `user_role` | `admin` or `team` |
| `created_at` | timestamptz | Auto-set |

**Business usage**: Every authenticated user has a profile. Role determines what they can do.

---

### `tactics`

Global tactic library. All tactics apply to every campaign type.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | e.g. "Display", "Demand Gen", "YouTube", "Social", "3P Tags" |
| `active` | boolean | Soft delete; only active tactics shown in UI |
| `created_at` | timestamptz | |

**Display order**: Controlled by `TACTIC_DISPLAY_ORDER` in `lib/campaign-templates.ts`, not by DB sort order.

**Enablement rule**: A tactic is "Enabled" for a campaign type if ≥1 nameplate is assigned to it in the template. Disabled tactics are excluded from generation.

---

### `regions`

Global region library. Currently not used as a FK in structures (regions are stored as text).

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | e.g. "CEN", "PAC", "PRA" |
| `active` | boolean | Soft delete |
| `created_at` | timestamptz | |

---

### `languages`

Global language library. ISO-style language codes.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `code` | text | e.g. "ENG", "FRE", "CHS", "CHT", "HIN", "PUN" |
| `active` | boolean | Soft delete |
| `created_at` | timestamptz | |

---

### `nameplates`

Vehicle model nameplates. Each nameplate belongs to a tactic category.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | e.g. "Tacoma", "Corolla", "RAV4" |
| `category` | text nullable | Tactic category: "Display", "Demand Gen", "Social", "YouTube", or null |
| `audience` | text nullable | Optional audience segment, e.g. "FamilyBuilders" |
| `active` | boolean | Soft delete |
| `created_at` | timestamptz | |

---

### `campaigns`

Campaign instances. Each campaign belongs to a campaign type.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | e.g. "P&S 2025 Q3" |
| `campaign_type` | text | Name of the campaign type (NOT a FK — stored as text) |
| `start_date` | date nullable | Campaign start |
| `end_date` | date nullable | Campaign end |
| `status` | enum `campaign_status` | `active`, `locked`, or `archived` |
| `copied_from_campaign_id` | uuid nullable | Source campaign if copied |
| `created_at` | timestamptz | |

**Note**: `campaign_type` is stored as text for flexibility. It is matched to `campaign_types.name` at query time.

---

### `campaign_types`

Admin-defined campaign type definitions. These are the templates.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `name` | text | e.g. "P&S", "ITTT", "Newcomer" |
| `active` | boolean | Soft delete |
| `created_at` | timestamptz | |

---

### `campaign_type_regions`

Defines the region/sub-region hierarchy for a campaign type template.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_type_id` | uuid FK → campaign_types | |
| `region_name` | text | Leaf region name, e.g. "CEN", "OTDA", "VTDA" |
| `parent_region_name` | text nullable | Parent group, e.g. "CEN" groups "OTDA", "SWOTDA", "NOTDA" |
| `sort_order` | integer | Controls display order |
| `created_at` | timestamptz | |

**Unique key**: `(campaign_type_id, region_name)`

---

### `campaign_type_region_languages`

Default languages selected for a region in a campaign type template.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_type_region_id` | uuid FK → campaign_type_regions | |
| `language_id` | uuid FK → languages | |
| `created_at` | timestamptz | |

**Replaced on save** — all existing rows for a region are deleted, then re-inserted.

---

### `campaign_type_region_tactic_nameplates`

Default nameplates assigned per (region, tactic, variant) in a campaign type template.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_type_region_id` | uuid FK → campaign_type_regions | |
| `tactic_id` | uuid FK → tactics | |
| `variant` | text | Creative variant. DEFAULT `'Regular'`. e.g. "Regular", "Animated", "Video", "Carousel" |
| `nameplate_id` | uuid FK → nameplates | |
| `created_at` | timestamptz | |

**Unique key**: `(campaign_type_region_id, tactic_id, variant, nameplate_id)`

**Replaced on save** — scoped delete per `(region, tactic, variant)`, then re-insert.

**Variant behaviour**: Non-Social tactics always use `variant = 'Regular'`. Social tactic can have up to 4 variant entries per nameplate.

---

### `campaign_structures`

One row per unique `(campaign, tactic, region, variant)`. Created by `generateCampaignStructures()`.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_id` | uuid FK → campaigns | |
| `tactic_id` | uuid FK → tactics | |
| `region_name` | text | Plain text — no FK to regions table |
| `variant` | text | Creative variant. DEFAULT `'Regular'` for backward compatibility |
| `created_at` | timestamptz | |

**Unique key**: `(campaign_id, tactic_id, region_name, variant)` — enforced by index `uq_campaign_structure_variant`

**Why text region?** Flexibility: region names in structures may differ from the global regions library. Regions are stored as text for forward compatibility.

---

### `campaign_structure_languages`

Languages active for a campaign structure.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_structure_id` | uuid FK → campaign_structures | |
| `language_id` | uuid FK → languages | |
| `created_at` | timestamptz | |

**Additive only** — generation inserts missing rows, never deletes.

---

### `campaign_structure_nameplates`

Nameplates active for a campaign structure.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_structure_id` | uuid FK → campaign_structures | |
| `nameplate_id` | uuid FK → nameplates | |
| `created_at` | timestamptz | |

**Additive only** — generation inserts missing rows, never deletes.

---

### `campaign_tracker_items`

One execution-state row per `(campaign_structure, nameplate, language)`.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_id` | uuid FK → campaigns | Denormalized for convenience queries |
| `campaign_structure_id` | uuid FK → campaign_structures | |
| `nameplate_id` | uuid FK → nameplates | |
| `language_id` | uuid FK → languages | |
| `status` | text | `pending`, `approval_pending`, or `live` |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | Auto-updated by `set_updated_at` trigger |

**Unique key**: `(campaign_structure_id, nameplate_id, language_id)`

**Status transitions**:
- Standard tactics: `pending → live`
- Social tactic: `pending → approval_pending → live`

**Progress formula**: `live / total` (approval_pending is NOT counted as done)

---

### `campaign_tracker_history`

Immutable append-only event log. Written exclusively by the `log_tracker_status_change` Postgres trigger.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `campaign_id` | uuid FK → campaigns | |
| `tracker_item_id` | uuid FK → campaign_tracker_items | |
| `nameplate_id` | uuid FK → nameplates | Denormalized for fast queries |
| `language_id` | uuid FK → languages | Denormalized for fast queries |
| `old_status` | text | Status before the change |
| `new_status` | text | Status after the change |
| `changed_by` | uuid nullable | auth.users.id of the actor |
| `created_at` | timestamptz | Exact time of the change |

**Update shape**: `Record<string, never>` — this table is **never updated**, only inserted by trigger.

**Source of truth for**: Timeline reports, Daily Go-Live Trend chart.

---

## Postgres Triggers

### `set_updated_at`
Fires `BEFORE UPDATE` on `campaign_tracker_items`. Sets `updated_at = NOW()`.

### `log_tracker_status_change`
Fires `AFTER UPDATE OF status` on `campaign_tracker_items`.
Writes one row to `campaign_tracker_history` when `NEW.status <> OLD.status`.
This trigger is the **only** writer to the history table.

---

## Relationships Diagram

```
auth.users ──────────────────────┐
                                 ▼
                            profiles (role)
                                 
tactics ◄──────────────────────────────────────────────────────┐
                                                               │
campaign_types                                                 │
    └── campaign_type_regions                                  │
          ├── campaign_type_region_languages ──► languages      │
          └── campaign_type_region_tactic_nameplates ──► nameplates
                     │ tactic_id ──────────────────────────────┘

campaigns (campaign_type: text)
    └── campaign_structures (campaign_id, tactic_id, region_name, variant)
          ├── campaign_structure_languages ──► languages
          ├── campaign_structure_nameplates ──► nameplates
          └── campaign_tracker_items (campaign_structure_id, nameplate_id, language_id)
                     │
                     ▼ (trigger)
               campaign_tracker_history
```

---

## Schema Evolution Rules

1. **Always additive** — use `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
2. **Always idempotent** — use `CREATE INDEX IF NOT EXISTS`, `DROP CONSTRAINT IF EXISTS`
3. **Never destructive** — no DROP TABLE, no DROP COLUMN
4. **Always provide DEFAULT** — for new NOT NULL columns, to preserve existing rows
5. **Append only** — add new SQL blocks at the bottom of `supabase/schema.sql`
6. **Manual apply** — paste into Supabase SQL editor, never auto-migrate
