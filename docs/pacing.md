# Pacing

Budget pacing synced from Google Sheets.

**Routes:** `/pacing`, `/pacing/ittt-july`, `/pacing/newcomer-july`, `/pacing/partservice`, tactic detail under `/pacing/[viewSlug]/[tacticSlug]`

---

## What

Pacing shows whether spend is under / on / over expected for each reporting region and tactic.

Data comes from a Google Spreadsheet (server-side read), not from the Tracker.

---

## Views (current)

| Slug | Label use |
|---|---|
| `ittt-july` | ITTT |
| `newcomer-july` | Newcomer |
| `partservice` | Part Service |

Defined in `lib/pacing/constants.ts`.

ITTT import patterns: Display = `JanDec`; Demand Gen / Social / YouTube = current Eastern Canada month at sync time (`Aug_Base_*` in August, `Sep_Base_*` in September, etc.). Not hardcoded to July.

---

## Sync

| Step | Who | Action |
|---|---|---|
| Validate connection | Admin | `validatePacingConnection` (read-only Sheets check) |
| Enable live sync | Ops | Set `PACING_LIVE_SYNC_ENABLED=true` |
| Sync now | **Any authenticated user** | `syncPacingView(viewSlug)` |

Sync is intentionally **not** admin-only.

Sheets access is **read-only**. Credentials never ship to the browser.

---

## Math (do not break)

- Status thresholds live in `lib/pacing/status.ts`
- Rollups are **weighted**: `SUM(spent) / SUM(expected) × 100`
- Never average per-campaign percentages

ITTT YouTube display may filter regions (e.g. show PAC only) via `lib/pacing/resolve-campaign.ts`.

---

## Related

- UI: `components/pacing/*`
- Actions: `app/(protected)/pacing/actions.ts`
- Sync: `lib/pacing-sync/*`
- Calc: `lib/pacing/*`
