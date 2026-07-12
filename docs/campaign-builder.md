# Campaign Builder

The Campaign Builder is the core admin workflow for configuring campaign type templates and generating campaign structures.

---

## Two Modes, One Component

`components/campaign-type-builder.tsx` serves both:

| Mode | Route | Context |
|---|---|---|
| **Template Mode** | `/campaign-types/[id]` | Edit campaign type defaults |
| **Campaign Mode** | `/campaign-builder/[campaignId]` | Configure + generate a specific campaign |

---

## Routes & Files

| Route | File | Purpose |
|---|---|---|
| `/campaign-builder` | `app/(protected)/campaign-builder/page.tsx` | Hub — campaigns grouped by type |
| `/campaign-builder/[id]` | `app/(protected)/campaign-builder/[campaignId]/page.tsx` | Per-campaign structure editor |
| `/campaign-types/[id]` | `app/(protected)/campaign-types/[id]/page.tsx` | Template editor |
| Generate action | `app/(protected)/campaigns/actions.ts` | `generateCampaignStructures()` |
| Save template | `app/(protected)/campaign-types/actions.ts` | `saveCampaignTypeTemplate()` |
| Template resolver | `lib/templates.ts` | `resolveCampaignTypeTemplate()` |
| Fallback templates | `lib/campaign-templates.ts` | In-code fallback (P&S, ITTT) |
| Variant helpers | `lib/variants.ts` | Social variant constants |

---

## Campaign Type Template

A **Campaign Type** (P&S, ITTT, Newcomer) defines:

- Region/sub-region hierarchy
- Default languages per region
- Default nameplates per (region × tactic × variant)

### Storage

```
campaign_types
  └── campaign_type_regions (region_name, parent_region_name, sort_order)
        ├── campaign_type_region_languages (language_id)
        └── campaign_type_region_tactic_nameplates (tactic_id, variant, nameplate_id)
```

### Template resolution

`resolveCampaignTypeTemplate(campaignType)` in `lib/templates.ts`:

1. Query `campaign_types` by name
2. If `campaign_type_regions` rows exist → `source: "db"`
3. Else fall back to `CAMPAIGN_TEMPLATES` in code → `source: "fallback"`
4. Neither available → `source: "none"`

New types should be configured in the DB. In-code fallback is temporary resilience.

---

## Region Hierarchy

### ITTT example (from `lib/campaign-templates.ts`)

| Parent | Leaf regions | Default languages |
|---|---|---|
| CEN | OTDA, SWOTDA, NOTDA | CHS, CHT, FIL, HIN, PUN, ARB, SPN (varies) |
| PAC | VTDA, BCITDA | CHT, FIL, HIN, etc. |
| PRA | AB, MB, SK | FRE |
| — | ATL, QUB | FRE |

### P&S example

| Parent | Leaf | Languages |
|---|---|---|
| — | CEN, PAC, PRA | CHS, CHT, FIL, HIN, PUN |

Regions are stored as `region_name` (leaf) + `parent_region_name` (group) in `campaign_type_regions`.

---

## CampaignTypeBuilder UI

### Internal state

```typescript
type LocalRegion = {
  dbId: string | null;
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  selectedLangIds: Set<string>;
  tacticNameplateIds: Map<string, Set<string>>;  // key: variantKey(tacticId, variant)
};
```

### Layout

```
┌─────────────────────────────────────────────────┐
│ Left sidebar: Regions list                      │
│  ├── CEN                                        │
│  │   ├── OTDA                                   │
│  │   ├── SWOTDA                                 │
│  │   └── NOTDA                                  │
│  ├── PAC                                        │
│  └── ATL                                        │
├─────────────────────────────────────────────────┤
│ Right panel: Selected region editor               │
│                                                 │
│  [Display] [Demand Gen] [YouTube] [Social]      │
│                                                 │
│  (Social selected):                               │
│  [● Regular] [Animated] [Video] [Carousel]      │
│                                                 │
│  Languages: [ENG ✓] [FRE ✓] [CHS]              │
│                                                 │
│  Selected Nameplates  │  Available Nameplates   │
│  [Tacoma Gas]         │ [Corolla Gas]           │
└─────────────────────────────────────────────────┘
```

---

## Tactics

Global library from `tactics` table. Display order from `TACTIC_DISPLAY_ORDER`:

```
Display → Demand Gen → YouTube → Social → 3P Tags
```

### Tactic enablement

Computed by scanning all regions + variant keys:
- **Enabled** if any `variantKey(tacticId, *)` has ≥1 nameplate
- **Disabled** if all nameplate sets empty → dashed border, "off" badge, excluded from generation

---

## Variants (Social only)

| Constant | Value |
|---|---|
| `DEFAULT_VARIANT` | `"Regular"` |
| `SOCIAL_VARIANTS` | Regular, Animated, Video, Carousel |

Non-Social tactics always use `variant = 'Regular'`.

Composite key: `variantKey(tacticId, variant)` → `"tacticId::Regular"`

### Database impact

- `campaign_structures.variant` — part of unique key
- `campaign_type_region_tactic_nameplates.variant` — part of unique key

---

## Languages

- Selected per region from global `languages` library
- Language codes: ENG, FRE, CHS, CHT, HIN, PUN, FIL, SPN, ARB, etc.
- Quick-create inline via `quickCreateLanguage()` server action
- On save: all existing language rows for a region deleted, then re-inserted

---

## Nameplates

- Selected per (region, tactic, variant) from global `nameplates` library
- Each nameplate may have `category` (tactic filter) and `audience` (segment label)
- Quick-create inline via `quickCreateNameplate()` server action
- On save: scoped delete per (region, tactic, variant), then re-insert

---

## Save Template

`saveCampaignTypeTemplate()` in `campaign-types/actions.ts`:

1. `requireAdmin()`
2. Upsert `campaign_type_regions` for each region
3. Replace `campaign_type_region_languages` per region
4. Replace `campaign_type_region_tactic_nameplates` per (region, tactic, variant)
5. `revalidatePath()` for template and builder routes

---

## Structure Generation

`generateCampaignStructures(campaignId, nodes)` in `campaigns/actions.ts`:

### Input: GenerateNodeInput

```typescript
type GenerateNodeInput = {
  region: string;
  tacticId: string;
  variant?: string;       // defaults to "Regular"
  languageIds: string[];
  nameplateIds: string[];
};
```

### Steps

```mermaid
flowchart TD
    A[Filter nodes with nameplates] --> B[Build desiredKeys set]
    B --> C[For each node: upsert campaign_structure]
    C --> D[syncCampaignStructureChildren]
    D --> E[Sync languages + nameplates + tracker items]
    E --> F[pruneCampaignStructuresNotInDesiredSet]
    F --> G[Return counts]
```

1. Only active campaigns
2. Skip nodes with zero nameplates
3. Upsert structure on `(campaign_id, tactic_id, region_name, variant)`
4. Sync children: languages, nameplates, tracker items (additive per structure)
5. Prune structures not in desired set (cascade deletes orphaned tracker items)
6. Return `{ structures, trackerItems, removedStructures }`

### Tracker item creation

One `campaign_tracker_item` per `(nameplate × language)` per structure, all `status = 'pending'`.

---

## Campaign Builder Hub

`/campaign-builder` lists campaign types as folders with campaigns inside:

- **Draft** (no structures) → "Configure Structure" → `/campaign-builder/[id]`
- **Generated** → "Edit Structure" + "Work Tracker" links

---

## Connection to Tracker

After generation:

1. `campaign_structures` define what exists per (tactic, region, variant)
2. `campaign_tracker_items` hold execution state
3. Tracker reads these tables — no separate "publish" step
4. Re-generation syncs changes: new nameplates/languages add items; removed structures are pruned

---

## Connection to Timeline

- Timeline uses `campaign_structure_nameplates` order for nameplate sorting
- Region parents from `campaign_type_regions` drive heading grouping
- Configured languages per nameplate drive "All Lang" display

---

## Admin-Only Operations

All builder actions require `requireAdmin()`:
- Save template
- Generate structures
- Quick-create nameplates/languages
- Delete campaigns/nameplates
