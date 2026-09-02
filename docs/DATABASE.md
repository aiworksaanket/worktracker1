# Database

Canonical schema file: [`supabase/schema.sql`](../supabase/schema.sql)  
Migrations: [`supabase/migrations/`](../supabase/migrations/) (apply manually in Supabase SQL Editor)

---

## ER overview

```mermaid
erDiagram
  profiles ||--o{ campaigns : optional
  campaign_types ||--o{ campaign_type_regions : has
  campaign_type_regions ||--o{ campaign_type_region_tactic_languages : has
  campaign_type_regions ||--o{ campaign_type_region_tactic_nameplates : has
  campaigns ||--o{ campaign_structures : has
  campaign_structures ||--o{ campaign_structure_languages : has
  campaign_structures ||--o{ campaign_structure_nameplates : has
  campaign_structures ||--o{ campaign_tracker_items : has
  campaign_tracker_items ||--o{ campaign_tracker_history : logged
  pacing_views ||--o{ pacing_campaign_rows : has
  pacing_views ||--o{ pacing_sync_runs : has
```

---

## Table groups

### Auth

| Table | Purpose |
|---|---|
| `profiles` | App profile: `full_name`, `role` (`admin`\|`team`) |

**Integrity:** trigger blocks `role` changes from authenticated app sessions. `authenticated` may UPDATE `full_name` only.

### Global libraries

| Table | Purpose | Key constraints |
|---|---|---|
| `tactics` | Display, Social, YouTube, … | unique `name` |
| `regions` | Optional global list (structures use text names) | unique `name` |
| `languages` | Language codes | unique `code` |
| `nameplates` | Ad nameplates | unique `name` |
| `nameplate_groups` | Org buckets for Builder filtering | unique `name` |
| `nameplate_group_members` | Nameplate ↔ group | PK `(group_id, nameplate_id)` |
| `campaign_type_nameplate_groups` | Type ↔ group (Builder catalog) | PK `(campaign_type_id, group_id)` |

### Campaign types (templates)

| Table | Purpose |
|---|---|
| `campaign_types` | Type name + `active` flag |
| `campaign_type_regions` | Region tree (`region_name`, `parent_region_name`, `sort_order`) |
| `campaign_type_region_tactic_languages` | Default languages per region/tactic/variant |
| `campaign_type_region_tactic_nameplates` | Default nameplates per region/tactic/variant |
| `campaign_type_region_languages` | Legacy region-wide languages (cleared on modern saves) |
| `campaign_type_nameplate_groups` | Which nameplate groups this type offers in Builder |

### Campaigns & generated structures

| Table | Purpose |
|---|---|
| `campaigns` | Instance: name, `campaign_type` **text**, dates, `status`, optional `copied_from_campaign_id` |
| `campaign_structures` | Unique `(campaign_id, tactic_id, region_name, variant)` |
| `campaign_structure_languages` | Languages on a structure |
| `campaign_structure_nameplates` | Nameplates on a structure |

**Note:** `campaigns.campaign_type` is not a FK — it matches `campaign_types.name` in queries. Renaming a type updates campaign rows in the rename action.

### Tracker runtime

| Table | Purpose |
|---|---|
| `campaign_tracker_items` | One row per structure × nameplate × language; `status`, `go_live_date` |
| `campaign_tracker_history` | Append-ish audit of status changes |

**Status CHECK:** `pending` \| `approval_pending` \| `live`  
**History:** inserted by trigger `log_tracker_status_change` when `status` changes. App code should not insert history for normal updates.

### Pacing

| Table | Purpose |
|---|---|
| `pacing_views` | e.g. `ittt-july`, `newcomer-july`, `partservice` |
| `pacing_campaign_rows` | Imported sheet rows + computed fields |
| `pacing_view_rollups` / region rollups | Aggregates for UI |
| `pacing_sync_runs` | Sync run log (`triggered_by`, status, timings) |

---

## Campaign status values

| DB value | UI label | Tracker | Dashboard |
|---|---|---|---|
| `active` | Active | Editable | Included |
| `locked` | Inactive | Editable | Hidden |
| `archived` | Archived | Read-only | Hidden |

---

## Important indexes / uniques (conceptually)

- Tracker item unique: `(campaign_structure_id, nameplate_id, language_id)`
- Structure unique: `(campaign_id, tactic_id, region_name, variant)`
- Unique names/codes on libraries and campaigns

Exact index names live in `schema.sql`.

---

## How migrations are done

1. Add `supabase/migrations/YYYYMMDDHHMMSS_name.sql`
2. Update `schema.sql` so it stays the canonical picture
3. Run SQL in Supabase SQL Editor
4. Document in [changelog.md](./changelog.md) / BRAIN if user-facing

Never rely on “it will auto-migrate on Vercel deploy.”
