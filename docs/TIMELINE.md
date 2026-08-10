# Timeline

Client-facing status report generator.

**Route:** `/timeline`

---

## What

Timeline builds a formatted report of ads that are **currently live**, grouped by region rules, tactics, nameplates, and languages.

It is **read-only**. Generating a timeline does **not** write tracker or history tables.

---

## How it works

1. User picks campaign type and/or campaign, optional date range  
2. Client calls `generateTimeline(filters)`  
3. Server validates filters (UUIDs, dates, range)  
4. Loads campaigns → structures → tracker items  
5. Keeps items with `status = live` and a `go_live_date`  
6. Applies date filters on go-live dates  
7. Builds `TimelineReport` via `lib/timeline.ts`  
8. When the selected campaign has optional flags ON, prepends **Tactic Summary**, **Trafficking Status**, and/or **Evergreen** as editable sections — not Tracker data  
9. UI can copy/export (see timeline export helpers)

---

## Region display rules

Hardcoded in `lib/timeline.ts` (e.g. PAC combined, CEN separate).  
Parents/order come from `campaign_type_regions`.

---

## Important

- Moving an item back to pending removes it from future timelines even if it was live before.  
- Do not add mutations to timeline actions.  
- History is **not** the primary source for “currently live” — tracker status is.  
- Optional **Tactic Summary**, **Trafficking Status**, and **Evergreen** are reporting templates — not Tracker data. Order: Summary → Trafficking Status → Evergreen → normal tactics. ITTT and Newcomer Summary templates differ; Trafficking Status is a separate editable text field (user pastes sheet links manually).

---

## Related

- UI: `components/timeline-workspace.tsx` (and related)
- Action: `app/(protected)/timeline/actions.ts`
- Model: `lib/timeline.ts`, `lib/timeline-export.ts`
