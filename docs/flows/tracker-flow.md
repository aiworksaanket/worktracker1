# Tracker Flow

See also: [tracker.md](../tracker.md)

## Page Load Flow

```mermaid
flowchart TD
    A[User navigates to /campaigns/id or /tracker] --> B{Route?}
    B -->|/tracker| C[resolveLatestTrackerCampaign]
    C --> D[Redirect to /campaigns/id]
    B -->|/campaigns/id| E[Parallel fetch: campaign, structures, items, tactics, libraries]
    E --> F[TrackerWorkspace renders]
```

## User Interaction Flow

```mermaid
flowchart TD
    A[TrackerWorkspace loads] --> B[User selects region in sidebar]
    B --> C[User selects tactic tab]
    C --> D[Filter items for region + tactic union all variants]
    D --> E[Render Kanban: Pending | Approval Pending | Live]
    E --> F[User drags card between columns]
    F --> G[Local state updates immediately]
    G --> H[User clicks Save]
    H --> I[Server action updates campaign_tracker_items.status]
    I --> J[Postgres trigger: log_tracker_status_change]
    J --> K[Insert campaign_tracker_history row]
```

## Status Transition Flow

```mermaid
stateDiagram-v2
    [*] --> pending: Generation creates item

    state "Non-Social" as ns {
        pending --> live: Drag to Live
    }

    state "Social" as soc {
        pending --> approval_pending: Drag to Approval
        approval_pending --> live: Drag to Live
    }

    live --> pending: Reset if needed
```

## Data Scoping

```mermaid
flowchart TD
    A[campaign_structures] --> B[Filter by selectedRegion]
    B --> C[Filter by selectedTacticId]
    C --> D[Union all variants for Social]
    D --> E[Get structure IDs]
    E --> F[Filter campaign_tracker_items by structure IDs]
    F --> G[Render as nameplate cards with language chips]
```

## Progress Calculation

```
progress = count(status === 'live') / count(all items in scope)
```

`approval_pending` is NOT included in the live count.

## Key Files

| Step | File |
|---|---|
| Campaign resolver | `lib/tracker.ts` |
| Page loader | `app/(protected)/campaigns/[id]/(tracker)/page.tsx` |
| UI | `components/tracker-workspace.tsx` |
| Board | `components/tracker-board.tsx` |
| Cards | `components/tracker-nameplate-card.tsx` |
| History | `components/history-modal.tsx` |
