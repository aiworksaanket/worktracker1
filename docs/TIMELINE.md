# Campaign Timeline

The Timeline module generates formatted in-market status reports from the tracker history event log. It is **read-only** against the database — the in-UI editor modifies an in-memory working document.

---

## Routes & Files

| Item | Location |
|---|---|
| URL | `/timeline` |
| Page | `app/(protected)/timeline/page.tsx` |
| Server action | `app/(protected)/timeline/actions.ts` → `generateTimeline()` |
| Client UI | `components/timeline-workspace.tsx` |
| Core logic | `lib/timeline.ts` → `buildTimelineReport()` |
| Validation | `lib/timeline-validation.ts` |
| Export | `lib/timeline-export.ts` |

---

## Purpose

When tracker items go Live, `campaign_tracker_history` captures the exact timestamp. Timeline reads this log and produces client-ready reports like:

```
[TDA] Toyota - ITTT July 2026 - Offer Display Banners - Regular MC Assets In-market Status:
  • PAC (VTDA & BCITDA): Jun 12 (Fri) onwards
      ○ TacomaGas & TundraGas (HIN, CHT & CHS) - Jun 12 (Fri)
      ○ PriusPlugHyb (FIL) - Jun 12 (Fri)
  • ATL: Fully Live by Jun 17 (Wed)
      ○ ...
```

One titled report per tactic. Used for client communication about which campaigns are in-market and when.

---

## User Filters

| Filter | Options |
|---|---|
| Campaign Type | P&S, ITTT, etc. |
| Campaign | Specific campaign or all campaigns of the type |
| Start Date | YYYY-MM-DD (inclusive) |
| End Date | YYYY-MM-DD (inclusive) |

Date filtering applies to `campaign_tracker_history.created_at` where `new_status = 'live'`.

---

## generateTimeline() Flow

```mermaid
flowchart TD
    A[Select filters] --> B[Resolve campaigns in scope]
    B --> C[Fetch campaign_structures]
    C --> D[Fetch campaign_tracker_items]
    D --> E[Build Coverage map per tactic+region]
    E --> F[Fetch history where new_status=live]
    F --> G[Join history → item → structure → nameplate → language]
    G --> H[Resolve region parents from template]
    H --> I[buildTimelineReport]
    I --> J[Return TimelineReport to client]
```

### Coverage

For each (tactic, region leaf):

```typescript
type Coverage = {
  tacticId: string;
  regionLeaf: string;
  total: number;    // all tracker items in scope
  reached: number;  // items with status = live
};
```

Drives "Fully Live by X" vs "X onwards" date labels.

---

## buildTimelineReport() Grouping

### Input: TimelineEvent

```typescript
type TimelineEvent = {
  trackerItemId: string;
  campaignId: string;
  campaignName: string;
  campaignType: string;
  regionLeaf: string;       // e.g. "VTDA"
  regionParent: string | null;  // e.g. "PAC"
  tacticId: string;
  tacticName: string;
  nameplateName: string;
  languageCode: string;
  newStatus: string;
  changedAt: string;        // ISO timestamp
  campaignStructureId: string;
};
```

### Grouping hierarchy

```
Tactic
  └── Region heading (combined/separate/standalone)
        └── Nameplate rows
              └── Language codes + date
```

### Region heading rules

Defined in `TIMELINE_REGION_RULES`:

| Parent | Rule | Heading example |
|---|---|---|
| PRA | `combined` | `PRA (AB & MB & SK)` |
| PAC | `combined` | `PAC (VTDA & BCITDA)` |
| CEN | `separate` | `CEN (OTDA)` |
| null (ATL, QUB) | `standalone` | `ATL` |

Sub-regions with identical row signatures under a combined parent share one heading block with merged rows.

### Date labels

| Condition | Label |
|---|---|
| All items in heading scope live on same date | `Fully Live by Jun 15 (Wed)` |
| Partially live or multiple go-live dates | `Jun 15 (Wed) onwards` |

Computed via `headingLiveStatusByKey` — counts live items and distinct go-live dates per heading scope.

### Date formatting

- Timezone: `America/Toronto` (`CAMPAIGN_TZ`)
- Format: `Mon DD (Weekday)` — e.g. `Jun 12 (Fri)`
- Anchored to noon UTC to avoid DST edge cases

### Language formatting

- Canonical order: `CHS, CHT, FIL, HIN, PUN, SPN, ARB, FRS`
- Comma-separated: `HIN, CHT & CHS` uses comma only (no Oxford "&" for languages)
- When all configured languages go live same day → `All Lang`

### Nameplate formatting

- Strip audience suffix: `Tacoma [FamilyBuilders]` → `Tacoma`
- Oxford join for multiple: `A & B` or `A, B & C`
- Sorted by Campaign Builder nameplate order per structure

### Title format

```
[TDA] Toyota - {campaignLabel} - {tacticTitleLabel} - Regular MC Assets In-market Status:
```

Tactic title mapping:
- Display → "Offer Display Banners"
- Demand Gen → "DemandGen"
- YouTube → "Digital Videos"
- Social → "Social"

Campaign label gets year appended if missing (from campaign dates or earliest event).

---

## Report Model (editable in UI)

```typescript
type TimelineReport = {
  generatedAt: string;
  tactics: TacticReport[];
};

type TacticReport = {
  title: string;           // editable
  regions: ReportRegionBlock[];
};

type ReportRegionBlock = {
  heading: string;         // editable — e.g. "PAC (VTDA & BCITDA)"
  dateLabel: string;       // editable — e.g. "Jun 12 (Fri) onwards"
  rows: ReportRow[];
};

type ReportRow = {
  nameplates: string;      // editable
  languages: string;       // editable
  date: string;            // editable — e.g. "Jun 12 (Fri)"
};
```

The workspace allows in-memory editing, validation, copy to clipboard, and export. Edits do not persist to the database.

---

## Validation Engine

`lib/timeline-validation.ts` provides pure validation with auto-fix functions:

- Detects empty rows, malformed dates, inconsistent headings
- Suggests fixes the user can apply in the editor
- Runs client-side on the generated report

---

## Deduplication

Events are deduplicated to the **latest** event per `trackerItemId` (an item may go live, reset to pending, and go live again).

---

## Tactic ordering in report

```
Display → Demand Gen → Social → YouTube → (others appended)
```

---

## Examples

### Combined PAC heading

When VTDA and BCITDA both have live events under PAC:

```
• PAC (VTDA & BCITDA): Jun 12 (Fri) onwards
    ○ TacomaGas (CHS, CHT) - Jun 12 (Fri)
```

### Separate CEN heading

```
• CEN (OTDA): Fully Live by Jun 10 (Mon)
    ○ CorollaGas (All Lang) - Jun 10 (Mon)
```

### Standalone ATL

```
• ATL: Jun 15 (Wed) onwards
    ○ RAV4 (FRE) - Jun 15 (Wed)
```

---

## What Timeline Never Does

- Write to `campaign_tracker_items`
- Write to `campaign_tracker_history`
- Modify campaign structures or templates
- Persist edited reports (working document only)
