# Work Tracker

The Work Tracker is where team members monitor and update the execution status of every ad in a campaign.

---

## Route

**URL**: `/campaigns/[id]`

**Server file**: `app/(protected)/campaigns/[id]/page.tsx`

**Client component**: `components/tracker-workspace.tsx`

---

## Page Loader

The server page fetches all data needed for the tracker in parallel:

```typescript
const [
  { data: campaign },
  { data: userProfile },
  { data: structures },
  // ... languages, nameplates, trackerItems, tactics
] = await Promise.all([...]);
```

### What it fetches

| Data | Table | Notes |
|---|---|---|
| Campaign | `campaigns` | Basic campaign info |
| Profile | `profiles` | Current user's role |
| Structures | `campaign_structures` | Includes `variant` column |
| Languages | `campaign_structure_languages` + `languages` | Per structure |
| Nameplates | `campaign_structure_nameplates` + `nameplates` | Per structure |
| Tracker Items | `campaign_tracker_items` | Full status for all items |
| Tactics | `tactics` | For tactic tab labels |

### StructureData shape

```typescript
type StructureData = {
  id: string;           // campaign_structure.id
  tacticId: string;
  tacticName: string;
  regionName: string;
  variant: string;      // "Regular" | "Animated" | "Video" | "Carousel"
  languageIds: string[];
  nameplateIds: string[];
};
```

---

## TrackerWorkspace Component

**File**: `components/tracker-workspace.tsx`

### Layout

```
┌──────────────────────────────────────────────────────────────────┐
│ TopNav (global)                                                  │
├──────────────────────────────────────────────────────────────────┤
│  Region Sidebar  │  Main Content Area                           │
│  ─────────────── │ ─────────────────────────────────────────── │
│  [CEN]          │  [Display] [Demand Gen] [Social] …           │
│  [PAC]          │  (tactic tabs)                                │
│  [PRA]          │                                               │
│                 │  ┌─────────────┬──────────────┬───────────┐  │
│                 │  │  PENDING    │  APPROVAL     │  LIVE     │  │
│                 │  │  (kanban)   │  PENDING      │  (kanban) │  │
│                 │  │             │  (kanban)     │           │  │
│                 │  └─────────────┴──────────────┴───────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### Region Selection

- Regions are derived from structures (unique `regionName` values)
- Regions are grouped by parent if campaign type has a hierarchy (CEN → OTDA, SWOTDA, etc.)
- The region sidebar shows all unique regions; clicking one filters the board

### Tactic Tab Selection

- Tactic tabs are deduplicated by `tacticId` (unique tactic per tab, ignoring variant)
- This means Social with 4 variants still shows only 1 "Social" tab
- Filtering by tactic unions all variant structures: all variants of Social for the selected region are shown together

```typescript
// Dedup by tacticId, preserving order
const tacticsForRegion = useMemo(() => {
  const seen = new Set<string>();
  return structures
    .filter((s) => s.regionName === selectedRegion)
    .filter((s) => { if (seen.has(s.tacticId)) return false; seen.add(s.tacticId); return true; });
}, [structures, selectedRegion]);
```

### Filtered Items

When a region + tactic is selected, all matching structures (including all variants) are included:

```typescript
const currentStructures = structures.filter(
  (s) => s.regionName === selectedRegion && s.tacticId === selectedTacticId
);
const currentStructureIds = new Set(currentStructures.map((s) => s.id));
const filteredItems = trackerItems.filter((i) => currentStructureIds.has(i.campaign_structure_id));
```

---

## Status Model

Every tracker item has exactly one status:

| Status | Meaning | Displayed in |
|---|---|---|
| `pending` | Not started | "Pending" column |
| `approval_pending` | Submitted for client review | "Approval Pending" column (Social only) |
| `live` | In-market / complete | "Live" column |

**Approval Pending column** is only shown when the selected tactic is Social.

**Progress**: `live / total` — approval_pending is NOT counted as done.

---

## Drag & Drop

Built with `@dnd-kit/core`.

### Social Tactic Flow

```
pending → approval_pending → live
```

(Two drags required: pending → approval, then approval → live)

### Non-Social Tactic Flow

```
pending → live
```

(One drag: pending → live)

### Backwards drag

All backwards transitions are allowed: `live → pending`, `live → approval_pending`, etc.

### Save behaviour

Status changes are batched in local state. A "Save" button commits all pending changes to the DB in a single server action call. Until saved, changes are visible only to the current user.

---

## History Modal

When a tracker item is clicked, a history modal opens showing all status transitions for that item — drawn from `campaign_tracker_history`.

**File**: `components/history-modal.tsx`

---

## Progress Bar

The tracker header shows overall completion progress:

```
[████████░░░░░░░] 64% Live (982 / 1520)
```

Computed from filtered items: `live / total`.

**File**: `components/tracker-header.tsx`

---

## Kanban Board Sections

**File**: `components/tracker-board.tsx`

Each column renders a list of `TrackerNameplateCard` components:

**File**: `components/tracker-nameplate-card.tsx`

Each card shows:
- Nameplate name
- Language code
- Status indicator
- Click to open history modal

---

## Admin vs Team Access

| Action | Admin | Team |
|---|---|---|
| View tracker | ✓ | ✓ |
| Drag items (update status) | ✓ | ✓ |
| Save status changes | ✓ | ✓ |
| Generate structures | ✓ | ✗ |
| Edit campaign type | ✓ | ✗ |

Status updates are permitted for both roles. Generation and template editing are admin-only.

---

## Data Flow: Status Update

```
User drags item to new column
        │
        ▼
Local state updated (optimistic)
        │
        ▼
User clicks Save
        │
        ▼
Server action: updateTrackerItems(items)
        │
        ▼
UPDATE campaign_tracker_items SET status = ?
WHERE id = ?
        │
        ▼ (Postgres trigger fires)
INSERT INTO campaign_tracker_history
  (campaign_id, tracker_item_id, nameplate_id, language_id, old_status, new_status, changed_by, created_at)
```

The trigger is `log_tracker_status_change` and runs automatically on every `UPDATE OF status`.

---

## Navigation

TopNav "Work Tracker" link points to the **latest campaign that has tracker items**:

```typescript
// layout.tsx
const { data: latestItemRow } = await supabase
  .from("campaign_tracker_items")
  .select("campaign_id")
  .order("created_at", { ascending: false })
  .limit(1)
  .maybeSingle();
```

If no items exist yet, it falls back to the most recently created campaign.
