# Campaign Builder

The Campaign Builder is the core admin workflow. It covers two related concerns:

1. **Campaign Type Template Editor** — configure the default structure for a campaign type
2. **Campaign Structure Builder** — configure and generate structures for a specific campaign

Both use the same `CampaignTypeBuilder` component (`components/campaign-type-builder.tsx`) in different modes.

---

## The Campaign Type Template

A **Campaign Type** (e.g. "P&S", "ITTT", "Newcomer") is a template that defines:
- Which **regions** and **sub-regions** exist
- Which **languages** are default-selected per region
- Which **nameplates** are default-selected per (region × tactic × variant)

This template is used as the starting point every time a campaign of that type is built.

### Template Storage

Templates are stored in three DB tables:
```
campaign_type_regions               ← region/sub-region hierarchy
  └── campaign_type_region_languages          ← default languages
  └── campaign_type_region_tactic_nameplates  ← default nameplates (includes variant)
```

### Template Resolution

`lib/templates.ts` → `resolveCampaignTypeTemplate(campaignType: string)`

Resolution is **DB-first, with in-code fallback**:
1. Look up the campaign type in `campaign_types` table
2. If found and has `campaign_type_regions` rows → use DB template
3. If not found OR no region rows → fall back to `lib/campaign-templates.ts` in-code template

Currently only P&S has an in-code fallback (kept for resilience). All new types should be configured in the DB.

---

## Route: Campaign Type Template Editor

**URL**: `/campaign-types/[id]`

**File**: `app/(protected)/campaign-types/[id]/page.tsx`

The page loader:
1. Fetches the campaign type
2. Fetches active languages, nameplates, tactics from global libraries
3. Fetches `campaign_type_regions` for this type
4. Fetches `campaign_type_region_languages` for all those regions
5. Fetches `campaign_type_region_tactic_nameplates` for all those regions
6. Builds `initialRegions` — each with `defaultLangIds` and `tacticNameplateIds` keyed by composite `variantKey(tacticId, variant)`
7. Renders `CampaignTypeBuilder` in template mode (no campaign context)

**Save Action**: `saveCampaignTypeTemplate()` in `app/(protected)/campaign-types/actions.ts`

---

## Route: Campaign Builder Hub

**URL**: `/campaign-builder`

**File**: `app/(protected)/campaign-builder/page.tsx`

Lists all campaign types as "folders" with campaigns grouped inside. Each campaign row shows:
- Draft status → "Configure Structure" button → `/campaign-builder/[campaignId]`
- Generated status → "Edit Structure" + "Work Tracker" links

---

## Route: Campaign Structure Builder

**URL**: `/campaign-builder/[campaignId]`

**File**: `app/(protected)/campaign-builder/[campaignId]/page.tsx`

The page loader:
1. Fetches the campaign
2. Resolves the campaign type template via `resolveCampaignTypeTemplate()`
3. Fetches existing campaign structures (if any) + their languages + nameplates
4. Fetches global libraries (tactics, languages, nameplates)
5. Fetches campaign type regions + their language/nameplate defaults
6. Builds `initialRegions` with composite `variantKey` keys
7. Renders `CampaignTypeBuilder` in **campaign mode** (has campaign context, shows Generate button)

---

## The CampaignTypeBuilder Component

**File**: `components/campaign-type-builder.tsx`

This is the central UI component for all template configuration. It manages:

### Internal State

```typescript
type LocalRegion = {
  dbId: string | null;
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  selectedLangIds: Set<string>;
  // Key: variantKey(tacticId, variant) → selected nameplate IDs
  tacticNameplateIds: Map<string, Set<string>>;
};
```

### UI Layout

```
┌─────────────────────────────────────────────────┐
│ Left sidebar: Regions list                      │
│  ├── [CEN]                                      │
│  ├── [PAC]                                      │
│  └── [PRA]                                      │
├─────────────────────────────────────────────────┤
│ Right panel: Selected region editor             │
│                                                 │
│  [Display] [Demand Gen] [YouTube] [Social ▼]    │
│                         (tactic tabs)           │
│                                                 │
│  (if Social selected):                          │
│  [● Regular] [Animated] [Video] [Carousel]      │
│                         (variant sub-tabs)       │
│                                                 │
│  Languages: [ENG ✓] [FRE ✓] [CHS] [CHT]        │
│                                                 │
│  Nameplates (grouped when library groups exist) │
│  ▶ P&S — 18 Nameplates                          │
│  ▶ Unassigned — 6 Nameplates                    │
│  (type links filter which groups appear;        │
│   dual-list only if the library has no groups)  │
└─────────────────────────────────────────────────┘
```

### Tactic Enablement

Computed by `enabledTacticIds` (a `useMemo`):
- Scans ALL regions + ALL variant keys
- A tactic ID is "enabled" if any `variantKey(tacticId, *)` has `npSet.size > 0`
- Disabled tactics shown with: dashed border, `off` badge, tooltip
- Disabled tactics still appear in tabs — admin can enable them by adding nameplates

### Social Variant Sub-tabs

When the "Social" tactic tab is selected:
- A second row of pill buttons appears: Regular | Animated | Video | Carousel
- Each pill switches `selectedVariant` state
- The `currentCompositeKey = variantKey(selectedTacticId, selectedVariant)` drives the nameplate panel
- Each variant is independent — adding nameplates to "Video" doesn't affect "Regular"

### Drag & Drop

Built with `@dnd-kit/core` and `@dnd-kit/sortable`. Two panels:
- **Selected nameplates** — drag out to remove
- **Available nameplates** — drag in to add
- `handleNpMove(npId, "selected" | "available")` updates the local Map

Languages use a similar two-panel drag system.

### Save Flow

`handleSave()`:
1. Iterates `regions`
2. For each region, iterates `tacticNameplateIds` Map
3. Uses `parseVariantKey(key)` to extract `tacticId` and `variant`
4. Builds `TemplateRegionInput[]` payload
5. Calls `saveCampaignTypeTemplate(campaignTypeId, regions)` server action

### Generate Flow

`handleGenerate()` (campaign mode only):
1. Iterates all regions and their `tacticNameplateIds` entries
2. For each key with `npSet.size > 0`, creates a `GenerateNodeInput`
3. `GenerateNodeInput` includes: `region`, `tacticId`, `variant`, `languageIds`, `nameplateIds`
4. Calls `generateCampaignStructures(campaignId, nodes)` server action
5. On success, redirects to `/campaigns/[id]` (Work Tracker)

---

## generateCampaignStructures (Server Action)

**File**: `app/(protected)/campaigns/actions.ts`

```typescript
export type GenerateNodeInput = {
  region: string;
  tacticId: string;
  variant?: string;   // defaults to "Regular" if omitted
  languageIds: string[];
  nameplateIds: string[];
};
```

For each node:
1. Requires auth (admin only)
2. Validates campaign is `active`
3. Skips nodes with `nameplateIds.length === 0`
4. Upserts `campaign_structures` on `(campaign_id, tactic_id, region_name, variant)`
5. Inserts missing rows in `campaign_structure_languages` (additive only)
6. Inserts missing rows in `campaign_structure_nameplates` (additive only)
7. Upserts `campaign_tracker_items` on `(campaign_structure_id, nameplate_id, language_id)`

All operations are **idempotent** — re-running never breaks existing data.

---

## saveCampaignTypeTemplate (Server Action)

**File**: `app/(protected)/campaign-types/actions.ts`

```typescript
export type TemplateRegionInput = {
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  languageIds: string[];
  tacticNameplates: { tacticId: string; variant?: string; nameplateIds: string[] }[];
};
```

For each region:
1. Upserts `campaign_type_regions` on `(campaign_type_id, region_name)`
2. Deletes + re-inserts `campaign_type_region_languages`
3. For each `(tacticId, variant)` pair: deletes + re-inserts `campaign_type_region_tactic_nameplates`

---

## Variant Architecture

### Constants (lib/variants.ts)

```typescript
export const DEFAULT_VARIANT = "Regular";
export const SOCIAL_TACTIC_NAME = "Social";
export const SOCIAL_VARIANTS = ["Regular", "Animated", "Video", "Carousel"];

// "tacticId::variant"
export function variantKey(tacticId: string, variant: string): string
export function parseVariantKey(key: string): { tacticId: string; variant: string } | null
export function variantsForTactic(tacticName: string): readonly string[]
```

### Rules

| Scenario | Variant |
|---|---|
| Any non-Social tactic | Always `"Regular"` |
| Social tactic | `"Regular"`, `"Animated"`, `"Video"`, or `"Carousel"` |
| Existing DB rows (migration) | Default `'Regular'` via column DEFAULT |
| Missing variant in payload | Falls back to `DEFAULT_VARIANT` in server action |

### Map Key Format

The UI internal state uses `Map<string, Set<string>>` where keys are composite:
```
"abc-123-tactic-id::Regular"
"abc-123-tactic-id::Animated"
"abc-123-tactic-id::Video"
```

Both page loaders build this map when constructing `initialRegions` from DB rows.

---

## Tactic Display Order

Defined in `lib/campaign-templates.ts`:

```typescript
export const TACTIC_DISPLAY_ORDER = [
  "Display",
  "Demand Gen",
  "YouTube",
  "Social",
  "3P Tags",
];
```

`orderTactics(tactics)` sorts any array of tactics by this order, with unknowns appended alphabetically.

---

## Quick Create

Admins can create new nameplates and languages inline without leaving the builder:
- `quickCreateNameplate(name, category)` → inserts into `nameplates` table
- `quickCreateLanguage(code)` → inserts into `languages` table

Both are server actions in `app/(protected)/campaigns/actions.ts`.

---

## Summary: Who Does What

| Actor | Action | Where |
|---|---|---|
| Admin | Configure campaign type template | `/campaign-types/[id]` |
| Admin | Create a campaign | Home page modal |
| Admin | Build/adjust campaign structure | `/campaign-builder/[campaignId]` |
| Admin | Generate structures + tracker items | `/campaign-builder/[campaignId]` → Generate button |
| Team | Update tracker item status | `/campaigns/[id]` (Work Tracker) |
