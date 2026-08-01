# Timeline Generation Flow

See also: [timeline.md](../timeline.md)

## End-to-End Flow

```mermaid
flowchart TD
    A[Admin selects filters on /timeline] --> B[Campaign type + optional campaign + date range]
    B --> C[generateTimeline server action]
    C --> D[Resolve campaigns in scope]
    D --> E[Fetch campaign_structures]
    E --> F[Fetch campaign_tracker_items → build Coverage map]
    F --> G[Fetch history where new_status=live + date filter]
    G --> H[Join: history → item → structure → nameplate → language]
    H --> I[Resolve region parents from campaign_type_regions]
    I --> J[Assemble TimelineEvent array]
    J --> K[buildTimelineReport]
    K --> L[Return TimelineReport to client]
    L --> M[TimelineWorkspace displays + allows edit/copy/export]
```

## buildTimelineReport Grouping

```mermaid
flowchart TD
    A[TimelineEvent array] --> B[Dedupe to latest event per trackerItemId]
    B --> C[Group by tacticId + regionLeaf]
    C --> D[Build rows per group: nameplates + languages + date]
    D --> E[Apply region heading rules]
    E --> F{Region rule?}
    F -->|combined PRA/PAC| G["Heading: parent (leaf1 & leaf2)"]
    F -->|separate CEN| H["Heading: parent (leaf)"]
    F -->|standalone ATL| I["Heading: leaf"]
    G --> J[Compute date label]
    H --> J
    I --> J
    J --> K{All live, same date?}
    K -->|Yes| L["Fully live by Mon DD (Day)"]
    K -->|No| M["Mon DD (Day) onwards"]
    L --> N[Stack tactic reports]
    M --> N
```

## Coverage → Date Label

```mermaid
flowchart LR
    A[Coverage: total vs reached] --> B{reached >= total?}
    B -->|Yes + same date| C[Fully live by X]
    B -->|No or multiple dates| D[X onwards]
```

## Read-Only Guarantee

```mermaid
flowchart LR
    A[campaign_tracker_history] -->|READ| B[generateTimeline]
    B -->|RETURN| C[TimelineReport in memory]
    C -->|EDIT| D[TimelineWorkspace local state]
    D -->|COPY/EXPORT| E[Clipboard / file]
    
    style B fill:#e8f5e9
    style D fill:#fff3e0
```

Timeline **never writes** to any database table.

## Key Files

| Step | File |
|---|---|
| Server action | `app/(protected)/timeline/actions.ts` |
| Report builder | `lib/timeline.ts` |
| Validation | `lib/timeline-validation.ts` |
| Export | `lib/timeline-export.ts` |
| UI | `components/timeline-workspace.tsx` |
