# ADR 0004 – Timeline Generator Architecture

**Date**: 2026  
**Status**: Accepted

---

## Context

Toyota Canada's marketing team sends regular in-market status updates to clients in a specific format:

> "[TDA] Toyota – {Campaign} – In-Market Status – Live"

With structured tactic/region/nameplate/language listings and dates.

Previously this was assembled manually from spreadsheets. The goal was to auto-generate it from the tracker data.

---

## Decision

Build the Timeline as a **pure read-only report generator** driven by `campaign_tracker_history`:

- The history table is the authoritative event log (written by Postgres trigger, never by app code)
- `generateTimeline()` reads history + structures + items to build a `TimelineEvent[]` array
- `buildTimelineReport()` groups events and applies formatting rules
- The result is displayed in an in-UI editor (for minor adjustments) and can be copied or exported

---

## Key Technical Choices

### History as Source of Truth

The timeline is generated from `campaign_tracker_history`, NOT from current `campaign_tracker_items.status`.

**Rationale**: History captures *when* items went live, not just *that* they are live. The Timeline needs timestamps for "Fully live by X" logic.

### "Fully live by X" vs "X onwards"

Coverage tracks total vs reached items per (tactic, region):
- `coverage.reached === coverage.total` → "Fully live by [latest date]"
- `coverage.reached < coverage.total` → "[earliest live date] onwards"

**Rationale**: The client report needs to distinguish between "all ads live" and "partial live + more coming."

### Eastern Canada Timezone

All date grouping uses `America/Toronto`:
- A tracker item that went live at 11:30 PM UTC on June 14 shows as June 14 EDT (not June 15 UTC)

**Rationale**: Marketing team is in Toronto; client communications reference Toronto business dates.

### Read-Only Server Action

`generateTimeline()` contains zero write operations.

**Rationale**: Reports should never mutate data. The separation of read (Timeline) from write (Tracker) is a safety guarantee.

### In-UI Editing

The generated report can be edited in-UI before copying. Validation (`lib/timeline-validation.ts`) catches common mistakes.

**Rationale**: Auto-generation handles 95% of the work; minor adjustments (wording, dates) are still needed.

---

## Alternatives Considered

| Alternative | Reason Not Chosen |
|---|---|
| Generate from current status only (no history) | No timestamps available; can't compute "Fully live by" |
| Store generated report in DB | Reports are derived data; storing them creates sync issues |
| Real-time live timeline (no generate button) | Too expensive to query for every render; button-based is correct |
| Single-campaign-only | Users need cross-campaign type reports |

---

## Consequences

- Timeline is decoupled from the Tracker — any tracker data corruption doesn't corrupt timeline history
- Timeline can look back at historical events regardless of current item status
- The generate-on-demand pattern means the page doesn't auto-update; users must click Generate again for fresh data
- If history rows are missing (e.g. trigger was disabled), the timeline will be incomplete — this is a data integrity concern, not a code bug

---

## Future Considerations

- Scheduled report generation could be added (e.g. weekly auto-report)
- Multi-campaign-type combined reports might be needed
- French language formatting for QUB/ATL regions
