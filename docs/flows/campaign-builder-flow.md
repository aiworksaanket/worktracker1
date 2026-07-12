# Campaign Builder Flow

See also: [campaign-builder.md](../campaign-builder.md)

## Template Configuration Flow

```mermaid
flowchart TD
    A[Admin opens /campaign-types/id] --> B[Load campaign type from DB]
    B --> C[Load regions, languages, nameplates, tactics]
    C --> D[CampaignTypeBuilder renders in template mode]
    D --> E[Admin configures per region: languages + nameplates per tactic/variant]
    E --> F[Save → saveCampaignTypeTemplate]
    F --> G[Upsert campaign_type_regions]
    G --> H[Replace campaign_type_region_languages]
    H --> I[Replace campaign_type_region_tactic_nameplates]
```

## Campaign Structure Generation Flow

```mermaid
flowchart TD
    A[Admin opens /campaign-builder/campaignId] --> B[resolveCampaignTypeTemplate]
    B --> C{Template source?}
    C -->|db| D[Load from campaign_type_* tables]
    C -->|fallback| E[Load from campaign-templates.ts]
    C -->|none| F[Empty — admin configures manually]
    D --> G[CampaignTypeBuilder in campaign mode]
    E --> G
    F --> G
    G --> H[Admin adjusts nameplates/languages per region]
    H --> I[Click Generate]
    I --> J[generateCampaignStructures]
    J --> K[Filter nodes with nameplates]
    K --> L[For each node: upsert campaign_structure]
    L --> M[syncCampaignStructureChildren]
    M --> N[Sync languages + nameplates + tracker items]
    N --> O[pruneCampaignStructuresNotInDesiredSet]
    O --> P[revalidatePath — redirect to tracker]
```

## Tactic Enablement Decision

```mermaid
flowchart TD
    A[Scan all regions + variant keys] --> B{Any nameplates for tactic?}
    B -->|Yes| C[Tactic ENABLED — included in generation]
    B -->|No| D[Tactic DISABLED — dashed UI, excluded from generation]
```

## Social Variant Flow

```mermaid
flowchart LR
    A[Select Social tactic tab] --> B[Show variant sub-tabs]
    B --> C[Regular]
    B --> D[Animated]
    B --> E[Video]
    B --> F[Carousel]
    C --> G[Separate nameplate set per variant]
    D --> G
    E --> G
    F --> G
    G --> H[Each variant → separate campaign_structure row]
```

## Key Files

| Step | File |
|---|---|
| Template save | `app/(protected)/campaign-types/actions.ts` |
| Generation | `app/(protected)/campaigns/actions.ts` |
| Structure sync | `lib/sync-campaign-structure.ts` |
| Prune obsolete | `lib/region-structure-cleanup.ts` |
| Template resolve | `lib/templates.ts` |
| UI | `components/campaign-type-builder.tsx` |
