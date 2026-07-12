# Pacing Sync Flow

See also: [pacing.md](../pacing.md)

## Configuration & Validation

```mermaid
flowchart TD
    A[Set env vars] --> B[PACING_SPREADSHEET_ID]
    A --> C[GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_SERVICE_ACCOUNT_JSON]
    B --> D{Configured?}
    C --> D
    D -->|No| E[Pacing UI shows not configured]
    D -->|Yes| F[Admin clicks Validate Connection]
    F --> G[validatePacingGoogleSheetConnection]
    G --> H[Check 4 worksheets exist]
    H --> I[Detect header rows per sheet]
    I --> J[Map columns against PACING_COLUMN_ALIASES]
    J --> K[Return validation report]
    K --> L{All pass?}
    L -->|Yes| M[Set PACING_LIVE_SYNC_ENABLED=true]
    L -->|No| N[Fix sheet or mapping]
```

## Sync Flow

```mermaid
flowchart TD
    A[Admin clicks Sync] --> B{Live sync enabled?}
    B -->|No| C[Error message]
    B -->|Yes| D[Insert pacing_sync_runs status=running]
    D --> E[fetchAllTacticSheetRows]
    E --> F[For each sheet: Display, Demand Gen, Social, YouTube]
    F --> G[classifyRowForPacingView]
    G --> H{Matches ITTT July pattern?}
    H -->|No| I[Skip row]
    H -->|Yes| J[parseRegionCode from campaign name]
    J --> K{Region found?}
    K -->|No| I
    K -->|Yes| L[enrichCampaignRow — calculate pacing %]
    L --> M[Upsert pacing_campaign_rows]
    M --> N[Track seen external_row_keys]
    N --> O[Deactivate rows not in sheet]
    O --> P[recomputeRegionRollups]
    P --> Q[Update sync run status=success]
    Q --> R[UI refreshes via revalidatePath]
```

## Calculation Flow

```mermaid
flowchart LR
    A[Raw sheet row] --> B[Parse budget, spent, flight dates]
    B --> C[deriveFlightEnd]
    C --> D[expectedSpendToDate]
    D --> E["pacingPct = spent / expected × 100"]
    E --> F[classifyPacingStatus]
    F --> G{Threshold?}
    G -->|< 90%| H[under]
    G -->|90-100%| I[on]
    G -->|> 100%| J[over]
```

## Rollup Flow

```mermaid
flowchart TD
    A[All active pacing_campaign_rows for view] --> B[Group by tactic + region]
    B --> C[SUM budget, spent, expected per group]
    C --> D["regionPacingPct = SUM(spent) / SUM(expected) × 100"]
    D --> E[Count under/on/over per region]
    E --> F[Delete + insert pacing_region_rollups]
    F --> G[loadPacingOverview reads rollups for UI]
```

## UI Display Flow

```mermaid
flowchart TD
    A[/pacing/ittt-july page] --> B[getPacingOverview]
    B --> C[Load pacing_campaign_rows + rollups]
    C --> D[buildViewSummary for KPIs]
    D --> E[buildTacticSummaries for cards]
    E --> F[PacingOverviewClient renders]
    F --> G[PacingKpiRow]
    F --> H[PacingTacticCard × 4]
    H --> I[PacingBar per region]
```

## Key Files

| Step | File |
|---|---|
| Config | `lib/pacing-sync/config.ts` |
| Fetch | `lib/pacing-sync/fetch-rows.ts` |
| Import filter | `lib/pacing/view-import.ts` |
| Calculate | `lib/pacing/calculate.ts` |
| Sync | `lib/pacing-sync/run-sync.ts` |
| Validate | `lib/pacing-sync/validate-connection.ts` |
| Load overview | `lib/pacing/load-overview.ts` |
| Actions | `app/(protected)/pacing/actions.ts` |
