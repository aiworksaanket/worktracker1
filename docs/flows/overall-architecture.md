# Overall Application Architecture

```mermaid
flowchart TB
    subgraph users [Users]
        Admin[Admin User]
        Team[Team User]
    end

    subgraph nextjs [Next.js Application]
        Proxy[proxy.ts Session Refresh]
        RSC[Server Components]
        SA[Server Actions]
        CC[Client Components]
    end

    subgraph data [Data Layer]
        SB[(Supabase PostgreSQL)]
        Auth[Supabase Auth]
    end

    subgraph external [External]
        GS[Google Sheets API]
    end

    Admin --> Proxy
    Team --> Proxy
    Proxy --> Auth
    Proxy --> RSC
    RSC --> SB
    CC --> SA
    SA --> SB
    SA --> GS
    GS -->|Pacing Sync| SB
```

## Module Interaction

```mermaid
flowchart LR
    CT[Campaign Type Template] --> CB[Campaign Builder]
    CB -->|generate| CS[Structures + Tracker Items]
    CS --> WT[Work Tracker]
    WT -->|status change| TH[Tracker History]
    TH --> TL[Timeline]
    CS --> DB[Dashboard]
    GS[Google Sheets] -->|sync| PA[Pacing]
```

## Request Lifecycle

```mermaid
sequenceDiagram
    participant Browser
    participant Proxy
    participant Layout
    participant Page as Server Component
    participant SB as Supabase

    Browser->>Proxy: GET /dashboard
    Proxy->>Proxy: Refresh auth cookies
    Proxy->>Layout: Authenticated
    Layout->>Page: Render with sidebar
    Page->>SB: Parallel fetch (campaigns, items, history)
    SB-->>Page: Data
    Page-->>Browser: HTML + client component props
```

## Sidebar Module Order

1. Dashboard → `/dashboard`
2. Campaign Pacing → `/pacing`
3. Tracker → `/tracker`
4. Campaign Timeline → `/timeline`
5. Campaign Builder → `/campaign-builder`
