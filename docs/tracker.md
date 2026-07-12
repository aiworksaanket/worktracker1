# Work Tracker

The Work Tracker is where team members monitor and update the execution status of every ad in a campaign.

---

## Routes & Files

| Item | Location |
|---|---|
| Primary URL | `/campaigns/[id]` |
| Auto-resolve URL | `/tracker` → latest campaign with tracker items |
| Server page | `app/(protected)/campaigns/[id]/(tracker)/page.tsx` |
| Client UI | `components/tracker-workspace.tsx` |
| Board | `components/tracker-board.tsx` |
| Nameplate cards | `components/tracker-nameplate-card.tsx` |
| History modal | `components/history-modal.tsx` |
| Campaign resolver | `lib/tracker.ts` → `resolveLatestTrackerCampaign()` |

---

## How Campaigns Are Stored

A campaign's execution state lives in three related tables:

```
campaigns
  └── campaign_structures (one per tactic × region × variant)
        └── campaign_tracker_items (one per nameplate × language)
              └── campaign_tracker_history (append-only, trigger-written)
```

Tracker items are created during `generateCampaignStructures()` — one row per `(nameplate × language)` for each structure. All items start at `status = 'pending'`.

---

## Page Loader

The server page fetches all data in parallel:

| Data | Table | Notes |
|---|---|---|
| Campaign | `campaigns` | Name, type, dates, status |
| Profile | `profiles` | Current user's role |
| Structures | `campaign_structures` | Includes `variant` column |
| Languages | `campaign_structure_languages` + `languages` | Per structure |
| Nameplates | `campaign_structure_nameplates` + `nameplates` | Per structure |
| Tracker Items | `campaign_tracker_items` | Full status for all items |
| Tactics | `tactics` | For tab labels |

### StructureData shape

```typescript
type StructureData = {
  id: string;
  tacticId: string;
  tacticName: string;
  regionName: string;
  variant: string;      // Regular | Animated | Video | Carousel
  languageIds: string[];
  nameplateIds: string[];
};
```

---

## UI Layout

```
┌──────────────────────────────────────────────────────────────┐
│ TrackerHeader (campaign name, progress, go-live date editor)   │
├──────────────┬───────────────────────────────────────────────┤
│ Region       │  [Display] [Demand Gen] [YouTube] [Social]      │
│ Sidebar      │  (tactic tabs — deduplicated by tacticId)      │
│              │                                                │
│  CEN         │  ┌──────────┬──────────────┬──────────┐       │
│   OTDA       │  │ PENDING  │  APPROVAL    │  LIVE    │       │
│   SWOTDA     │  │          │  PENDING     │          │       │
│  PAC         │  │ (cards)  │  (Social     │ (cards)  │       │
│   VTDA       │  │          │   only)      │          │       │
│  ATL         │  └──────────┴──────────────┴──────────┘       │
└──────────────┴───────────────────────────────────────────────┘
```

---

## Region Selection

- Regions derived from unique `regionName` values in structures
- Grouped by `parent_region_name` from campaign type template when available
- Clicking a region filters the board to that region's structures

---

## Tactic Tab Selection

- Tabs deduplicated by `tacticId` — Social with 4 variants shows one "Social" tab
- Filtering unions all variant structures for the selected (region, tactic):

```typescript
const currentStructures = structures.filter(
  (s) => s.regionName === selectedRegion && s.tacticId === selectedTacticId
);
const filteredItems = trackerItems.filter(
  (i) => currentStructureIds.has(i.campaign_structure_id)
);
```

---

## Status Model

| Status | Meaning | Column |
|---|---|---|
| `pending` | Not started | Pending |
| `approval_pending` | Awaiting client review | Approval Pending (Social only) |
| `live` | In-market / complete | Live |

### Progress

```
progress = live / total
```

`approval_pending` is NOT counted as done.

### Transitions

| Tactic | Flow |
|---|---|
| Social | `pending → approval_pending → live` |
| All others | `pending → live` |

---

## Drag & Drop

Built with `@dnd-kit/core` and `@dnd-kit/sortable`.

1. User drags a nameplate card between columns
2. Local React state updates immediately
3. Changes batch-saved to Supabase on demand (save button)
4. Server updates `campaign_tracker_items.status`
5. Postgres trigger `log_tracker_status_change` writes to `campaign_tracker_history`

### TrackerNameplateCard

Each card represents one nameplate with its language chips. Card position reflects aggregate status of its language items.

---

## History Modal

Per-item history view reads `campaign_tracker_history` for a specific tracker item, showing:
- Old status → new status
- Timestamp (Eastern Canada)
- Changed by (user name if available)

---

## Go-Live Date Editor

`components/go-live-date-editor-bar.tsx` allows setting explicit `go_live_date` on tracker items. Used when the team needs a planned go-live date separate from the actual status change timestamp.

---

## Dependencies on Other Modules

| Dependency | Relationship |
|---|---|
| Campaign Builder | Creates structures + tracker items via generation |
| Campaign Type template | Defines region hierarchy shown in sidebar |
| Timeline | Reads history written by tracker status changes |
| Dashboard | Aggregates current tracker item statuses |
| Pacing | Independent — no shared data with tracker |

---

## Workflow Summary

```mermaid
stateDiagram-v2
    [*] --> pending: Generation creates item
    pending --> live: Non-Social drag to Live
    pending --> approval_pending: Social drag to Approval
    approval_pending --> live: Social drag to Live
    live --> pending: Admin reset (if needed)
```

---

## Access Control

- **Team users:** Can view tracker and update statuses
- **Admin users:** Same + can access builder to modify structures
- All status saves go through server actions that verify authentication

---

## Tracker Entry Resolution

`/tracker` calls `resolveLatestTrackerCampaign()`:

1. Prefer the most recent campaign that has tracker items
2. Fall back to most recently created campaign
3. Return null → redirect to Campaign Builder

This prevents empty campaigns from hijacking the Tracker nav link.
