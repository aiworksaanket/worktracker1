# Campaign Pacing

Phase 1 pacing module for ITTT July. Monitors budget pacing from a Google Sheets workbook, syncs to Supabase, and displays KPI cards with horizontal progress bars per tactic and region.

---

## Routes & Files

| Item | Location |
|---|---|
| Landing | `/pacing` → redirects to `/pacing/ittt-july` |
| Overview | `/pacing/ittt-july` |
| Tactic detail | `/pacing/[viewSlug]/[tacticSlug]/page.tsx` |
| Server actions | `app/(protected)/pacing/actions.ts` |
| Overview loader | `lib/pacing/load-overview.ts` |
| Calculations | `lib/pacing/calculate.ts` |
| Status/thresholds | `lib/pacing/status.ts` |
| Constants | `lib/pacing/constants.ts` |
| Rollups | `lib/pacing/rollups.ts` |
| Import classifier | `lib/pacing/view-import.ts` |
| Sync engine | `lib/pacing-sync/run-sync.ts` |
| Sheet fetch | `lib/pacing-sync/fetch-rows.ts` |
| Validation | `lib/pacing-sync/validate-connection.ts` |
| Config | `lib/pacing-sync/config.ts` |
| Google auth | `lib/pacing-sync/google-auth.ts` |
| UI | `components/pacing/pacing-overview-client.tsx` |
| Tactic cards | `components/pacing/pacing-tactic-card.tsx` |
| Progress bars | `components/pacing/pacing-bar.tsx` |
| KPI row | `components/pacing/pacing-kpi-row.tsx` |
| CLI script | `scripts/validate-pacing-connection.ts` |

---

## Google Sheets Integration

### Workbook

- Spreadsheet ID from `PACING_SPREADSHEET_ID` env var
- Default ID: `1h0GVJkjMBWnLnNBauBU9TlUPpQReGr_gc6TRqmbvPZA`
- Four required worksheets: **Display**, **Demand Gen**, **Social**, **YouTube**

### Service account authentication

| Method | Env var | Environment |
|---|---|---|
| File path | `GOOGLE_APPLICATION_CREDENTIALS` | Local (`secrets/google-service-account.json`) |
| Inline JSON | `GOOGLE_SERVICE_ACCOUNT_JSON` | Vercel / hosted |

Priority: inline JSON first, then file path.

The service account must have **Viewer** access to the spreadsheet (shared with service account email).

### Column mapping

Headers matched case-insensitively (exact match only). Title row (`📊 Tier - 2 CAMPAIGN PACING TRACKER`) is skipped via `detectHeaderRow()`.

| Column key | Sheet header aliases |
|---|---|
| `campaignName` | "Campaign Name" |
| `flightStart` | "Went Live On" |
| `flightDays` | "Total Flight (Days)" |
| `budget` | "Budget" |
| `amountSpent` | "Amount Spent" |

**Derived (not imported):** `flightEnd = Went Live On + Total Flight (Days) − 1 day`

**Never imported** (human reference only):
Days Completed, Daily Cap, Current Per Day, Pacing (%), Remaining Budget, Total Spend (%), Days Remaining

---

## Validation

`validatePacingConnection()` — admin-only, read-only:

1. Authenticate with service account
2. Open spreadsheet metadata
3. Check all 4 worksheets exist
4. Detect header row per worksheet
5. Map columns against `PACING_COLUMN_ALIASES`
6. Count data rows
7. Return structured `PacingConnectionValidationReport`

UI: "Validate Connection" button in `PacingOverviewClient` shows report via `PacingValidationReport` component.

CLI: `npm run pacing:validate` (uses `tsx --env-file=.env.local`)

---

## Sync Flow

```mermaid
flowchart TD
    A[Admin clicks Sync] --> B{Configured?}
    B -->|No| C[Error: set env vars]
    B -->|Yes| D{Live sync enabled?}
    D -->|No| E[Error: enable PACING_LIVE_SYNC_ENABLED]
    D -->|Yes| F[Insert pacing_sync_runs running]
    F --> G[fetchAllTacticSheetRows]
    G --> H[classifyRowForPacingView per row]
    H --> I[enrichCampaignRow calculate pacing]
    I --> J[Upsert pacing_campaign_rows]
    J --> K[Deactivate missing rows]
    K --> L[recomputeRegionRollups]
    L --> M[Mark sync run success]
```

### External row key

```
{spreadsheetId}:{sheetName}:{rowNumber}
```

Unique across the entire workbook. Used for upsert conflict resolution.

### Deactivation

Rows in DB but not in latest sheet fetch get `is_active = false` (soft delete).

---

## Importer Rules (ITTT July)

### View slug

`ittt-july` — seeded in `pacing_views` with `campaign_type = 'ITTT'`

### Worksheet name patterns

| Worksheet | Campaign name must contain |
|---|---|
| Display | `JanDec_Base_Display` |
| Demand Gen | `Jul_Base_DemandGen` |
| Social | `Jul_Base_Social` |
| YouTube | `Jul_Base_YouTube` |

Rows not matching the pattern are silently skipped.

### Region parsing

`parseRegionCode()` scans campaign name for longest-match reporting tokens:

`OTDA, SWOTDA, NOTDA, PRA, VTDA, BCITDA, ATL`

### YouTube "Not Live"

If tactic is YouTube and `Went Live On` is empty:
- `is_live = false`
- `pacing_status = not_live`
- Excluded from KPIs, rollups, pacing math

### Campaign type

Comes from `pacing_views.campaign_type` — not parsed from campaign name tokens.

---

## Calculations

### Expected spend to date

```
expectedSpendToDate = budget × (elapsedDays / totalFlightDays)
```

- `totalFlightDays` = inclusive day count from flight start to flight end
- `elapsedDays` = inclusive days from flight start to min(**yesterday** (completed days, Eastern Canada), flight end)
- Zero if before flight start or no valid dates
- Uses Eastern Canada completed-as-of (`easternPacingAsOfKey()`)

### Campaign pacing %

```
pacingPct = (amountSpent / expectedSpendToDate) × 100
```

Null if expected spend is zero.

### Eligibility

`isPacingEligible(row)` = `row.isActive && row.isLive`

Only eligible rows count in KPIs and rollups.

### Thresholds

| Range | Status | Label | Bar color |
|---|---|---|---|
| < 90% | `under` | Under Pace | `#FCA5A5` |
| 90% – 100% | `on` | On Pace | `#86EFAC` |
| > 100% | `over` | Over Pace | `#93C5FD` |
| Not live | `not_live` | Not Live | `#D1D5DB` |

Constants: `PACING_UNDER_MAX = 90`, `PACING_ON_MAX = 100`

### Weighted rollups

**Never average campaign percentages.**

```
regionPacingPct = SUM(amountSpent) / SUM(expectedSpendToDate) × 100
overallPacingPct = SUM(amountSpent) / SUM(expectedSpendToDate) × 100
```

Region rollups stored in `pacing_region_rollups`, recomputed on every sync.

---

## Reporting Regions

Per tactic (from `ITTT_REPORTING_REGIONS`):

| Tactic | Regions |
|---|---|
| Display, Demand Gen, Social | OTDA, SWOTDA, NOTDA, PRA, VTDA, BCITDA, ATL |
| YouTube | OTDA, SWOTDA, NOTDA, PRA, VTDA, ATL |

Display order on tactic cards follows this list. Empty regions still shown with null pacing.

---

## KPI Calculations

`buildViewSummary()` aggregates eligible rows:

| KPI | Calculation |
|---|---|
| Total Budget | SUM(budget) |
| Amount Spent | SUM(amountSpent) |
| Overall Pacing % | Weighted spend/expected |
| Campaign Count | Count of eligible rows |
| Behind / On / Over counts | Per-row status classification |

Per-tactic summaries in `buildTacticSummaries()` add region rollups and per-tactic status counts.

---

## UI

### Overview page layout

```
Campaign Pacing                                    [Validate] [Sync]

[ITTT July tab]

┌─────────┬─────────┬─────────┬─────────┐
│ Budget  │ Spent   │ Pacing  │ Campaigns│  ← PacingKpiRow
└─────────┴─────────┴─────────┴─────────┘

┌──────────────────┬──────────────────┐
│ DISPLAY          │ DEMAND GEN       │  ← PacingTacticCard (2×2 grid)
│ Region | bar | % │ Region | bar | % │
├──────────────────┼──────────────────┤
│ SOCIAL           │ YOUTUBE          │
└──────────────────┴──────────────────┘

Legend: Under Pace · On Pace · Over Pace     Data as of: ...
```

### Tactic card structure

```
DISPLAY                              7 Campaigns

REGION                          PACING (%)

OTDA     [━━━━━━━━━━━━━━━━━━]     87.0%
SWOTDA   [━━━━━━━━━━━━━━━━━━]     87.2%
...

6 Under Pace · 0 On Pace · 1 Over Pace    View Details →
```

Horizontal progress bars (`PacingBar`): `h-2.5`, rounded, light grey track (`bg-muted`), colored fill by status.

### Admin controls

- **Validate Connection** — always available when configured (admin only)
- **Sync** — requires `PACING_LIVE_SYNC_ENABLED=true` (admin only)
- Non-admin users see data only, no sync buttons

---

## Data Flow Summary

```
Google Sheets (Tier-2 Pacing Tracker)
  ↓ fetchAllTacticSheetRows()
  ↓ classifyRowForPacingView() — filter by pattern + region
  ↓ enrichCampaignRow() — calculate pacing %
  ↓ upsert pacing_campaign_rows
  ↓ recompute pacing_region_rollups
  ↓ loadPacingOverview()
  ↓ PacingOverviewClient renders KPIs + tactic cards
```

---

## Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `PACING_SPREADSHEET_ID` | Yes | Google Sheet ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | One of two | Local service account file path |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | One of two | Inline JSON for Vercel |
| `PACING_LIVE_SYNC_ENABLED` | For sync | Must be `"true"` after validation |

See [deployment.md](./deployment.md).

---

## Current Limitations

1. **ITTT July only** — single pacing view; Newcomer not implemented
2. **Manual sync** — no cron/scheduled sync
3. **Separate from tracker** — pacing data does not connect to campaign structures
4. **Reporting regions ≠ builder regions** — parsed from sheet names, not template hierarchy
5. **No tactic detail page content** — route exists but detail view is minimal
6. **No dashboard integration** — pacing KPIs not shown on main dashboard
7. **Sample data removed** — empty DB shows zero-state, not demo data

---

## Future Plans

- Additional pacing views (Newcomer, P&S)
- Scheduled sync via Supabase cron or Vercel cron
- Dashboard pacing widget
- Tactic detail drill-down with per-campaign table
- Automated alerts for under-paced regions

See [future-roadmap.md](./future-roadmap.md).
