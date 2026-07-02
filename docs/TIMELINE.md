# Campaign Timeline

The Timeline module generates formatted in-market status reports from the tracker history event log. It is **read-only** — it never mutates any data.

---

## Route

**URL**: `/timeline`

**Page file**: `app/(protected)/timeline/page.tsx`

**Server action**: `app/(protected)/timeline/actions.ts` → `generateTimeline()`

**Client component**: `components/timeline-workspace.tsx`

**Core logic**: `lib/timeline.ts`

**Validation**: `lib/timeline-validation.ts`

**Export**: `lib/timeline-export.ts`

---

## Purpose

When tracker items go Live, the history log captures the exact timestamp. The Timeline reads this log and generates a formatted sentence like:

> "[TDA] Toyota – Tacoma – In-Market Status – Live"

With structured body:
- "Display: CEN (Mandarin, Punjabi, Hindi) – Fully Live by Jun 15"
- "Social: PAC (English, French) – Jun 18 onwards"

This report is used for client communication about which campaigns are live and when.

---

## Filter Options

The user selects:
- **Campaign Type** — e.g. "P&S", "ITTT"
- **Campaign** — specific campaign or "All campaigns of this type"
- **Start Date** / **End Date** — date range for live events (inclusive)

---

## generateTimeline (Server Action)

**File**: `app/(protected)/timeline/actions.ts`

### Input

```typescript
export type TimelineFilters = {
  campaignType: string;
  campaignId: string | null;   // null = all campaigns of the type
  startDate: string | null;    // YYYY-MM-DD
  endDate: string | null;      // YYYY-MM-DD
};
```

### Steps

1. Resolve campaigns in scope (by type or specific ID)
2. Fetch all structures for those campaigns
3. Fetch all tracker items for those structures → build `Coverage` map
4. Fetch history rows filtered by `new_status = 'live'` + optional date range
5. Resolve region parents and ordering from campaign type template
6. Assemble `TimelineEvent[]` by joining history → tracker_item → structure
7. Call `buildTimelineReport()` from `lib/timeline.ts`
8. Return `{ ok: true, report, eventCount }`

### Coverage

Coverage tracks: for a given (tactic, region leaf), how many tracker items exist and how many have reached `live` status.

This determines whether to use **"Fully Live by X"** (all items live) or **"X onwards"** (partially live).

```typescript
type Coverage = {
  tacticId: string;
  regionLeaf: string;
  total: number;     // total tracker items for this tactic+region
  reached: number;   // how many have status = live
};
```

---

## buildTimelineReport (lib/timeline.ts)

### Input

```typescript
type TimelineEvent = {
  trackerItemId: string;
  campaignId: string;
  campaignName: string;
  campaignType: string;
  regionLeaf: string;
  regionParent: string | null;
  tacticId: string;
  tacticName: string;
  nameplateName: string;
  languageCode: string;
  newStatus: string;
  changedAt: string;
};
```

### Grouping Logic

Events are grouped: **Tactic → Region → Nameplate → Language**

For each group, the latest event timestamp is used (a nameplate may go live multiple times if status is reset).

### Date Formatting

- Uses Eastern Canada timezone (`America/Toronto`)
- "Fully Live by Jun 15" when coverage.reached === coverage.total for that (tactic, region)
- "Jun 15 onwards" when partially live
- Dates formatted as "Mon DD" (e.g. "Jun 15")

### Oxford Comma Joins

Languages are joined with Oxford comma: "English, French, and Mandarin"

Regions are grouped by parent and joined: "OTDA, SWOTDA, and BCITDA (CEN)"

---

## Timeline Report Structure

```typescript
type TimelineReport = {
  title: string;           // "[TDA] Toyota – {campaignLabel} – In-Market Status – Live"
  sections: TimelineSection[];
  generatedAt: string;
};

type TimelineSection = {
  tactic: string;          // e.g. "Display"
  entries: TimelineEntry[];
};

type TimelineEntry = {
  regionDisplay: string;   // e.g. "CEN" or "OTDA, SWOTDA (CEN)"
  languageDisplay: string; // Oxford-comma joined languages
  dateDisplay: string;     // "Fully Live by Jun 15" or "Jun 15 onwards"
};
```

---

## Validation Engine (lib/timeline-validation.ts)

The `TimelineWorkspace` component lets users edit the generated report in-UI before exporting. The validation engine checks the edited report for issues.

### ValidationIssue

```typescript
type ValidationIssue = {
  severity: "error" | "warning";
  message: string;
  fix?: (draft: TimelineReport) => void;  // Auto-fix function
};
```

### What is validated

- Languages must exist in the global library
- Nameplates must exist in the global library
- Regions must match known regions
- No duplicate entries (same nameplate + language in multiple sections)
- Date ordering (no backwards dates)
- Weekday constraints
- Minimum spacing between entries

---

## Timeline Workspace UI

**File**: `components/timeline-workspace.tsx`

### Features

- **Filter controls**: Campaign type, campaign, date range
- **Generate button**: Triggers `generateTimeline()` server action
- **Preview panel**: Renders the report in formatted text
- **Edit mode**: Allows in-UI editing of any report field
- **Validation display**: Shows errors/warnings with auto-fix buttons
- **Copy**: Copies report text to clipboard in the expected format
- **Export**: Exports to file via `lib/timeline-export.ts`

---

## Important Rules

1. **Timeline is read-only** — `generateTimeline()` never writes to any table
2. **History is the source of truth** — only rows in `campaign_tracker_history` are used
3. **The trigger is the only writer** — history rows are never inserted manually
4. **Date range** scopes the history rows, not the campaign dates
5. **"live" status only** — Timeline only reports `new_status = 'live'` events
6. **Coverage is per (tactic, region_name)** — variants are not separated in Timeline output

---

## Error States

| Error | Cause |
|---|---|
| "No campaigns match the selected filters." | No campaigns for the type/id |
| "This campaign has no generated structures yet." | Structures not generated |
| "No live events found in the selected date range." | No history rows in range |
| "Matching events could not be resolved to campaign structures." | History row orphaned |

---

## Export Format

`lib/timeline-export.ts` provides helpers to export the report as a text document in the client-required format. The exact format matches the "[TDA] Toyota – {name} – In-Market Status – Live" naming convention used by Toyota Canada's marketing team.
