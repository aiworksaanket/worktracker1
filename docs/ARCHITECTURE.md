# Architecture

How WorkTracker360 is built today.

---

## Big picture

```mermaid
flowchart LR
  User[Team member browser]
  Next[Next.js 16 App Router]
  SA[Server Actions]
  Val[Validation]
  Auth[lib/auth]
  SB[Supabase JS client]
  DB[(Postgres)]
  Sheets[Google Sheets]

  User --> Next
  Next --> SA
  SA --> Auth
  SA --> Val
  SA --> SB
  SB --> DB
  SA --> Sheets
  Sheets -->|read only| SA
```

- **UI** is React Server Components + Client Components.
- **Writes** prefer Server Actions with auth + validation.
- **Database** access uses the **user session** (anon key + JWT). RLS applies.
- **Pacing** pulls from Google Sheets on the server; credentials never go to the browser.

---

## Request lifecycle

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant L as Protected layout
  participant A as Server Action
  participant V as Validation
  participant S as Supabase
  participant D as Postgres

  B->>P: Request
  P->>P: Refresh session cookie
  alt Not signed in
    P-->>B: Redirect /login
  else Signed in
    P-->>L: Continue
    L->>L: getSessionProfile()
    B->>A: Mutation / generate
    A->>A: requireUser/Admin
    A->>V: Validate input
    A->>S: Query/mutate
    S->>D: SQL + RLS
    D-->>B: Result via ActionResult
  end
```

---

## Authentication flow

1. User posts email/password via `components/login-form.tsx`.
2. Supabase Auth sets HTTP-only session cookies (SSR helper).
3. Every matched request hits `proxy.ts` → `lib/supabase/proxy.ts` `updateSession`.
4. Protected layout loads `profiles` via `getSessionProfile()` (`lib/auth.ts`, React `cache()`).
5. Sign-out: `POST /auth/signout`.

Public routes: `/login`, `/auth/*`.

---

## Authorization layers

| Layer | What it does |
|---|---|
| Proxy | Must be logged in for app routes |
| UI | Hides admin-only controls |
| Server Actions | `requireUser()` / `requireAdmin()` |
| Postgres RLS | Second line of defense (partial coverage) |
| DB trigger on `profiles.role` | Prevents role self-escalation |

See [authorization.md](./authorization.md).

---

## Module architecture

```mermaid
flowchart TD
  CT[Campaign Type template] --> CB[Campaign Builder]
  CB -->|generateCampaignStructures| ST[campaign_structures]
  CB --> TI[campaign_tracker_items]
  TI -->|team updates| TR[Tracker UI]
  TR -->|status change trigger| HI[campaign_tracker_history]
  TI --> TL[Timeline generate - read only]
  TI --> DB[Dashboard aggregations]
  TI --> CS[Campaign Status projection]
  CS -->|syncCampaignStatusSheet - batched, best-effort| GSheet[Google Sheet - client copy]
  GS[Google Sheets] -->|syncPacingView| PR[pacing_* tables]
  PR --> PU[Pacing UI]
```

Tracker execution data and pacing budget data are **separate pipelines**.

Campaign Status → Google Sheet is an **output-only, best-effort** flow: the service account owns one sheet per campaign (mapped in `campaign_status_sheets`), Tracker saves push status/dates in one batched call, and a Sheets failure never rolls back Tracker. The sheet is never a source of truth. See [campaign-status.md](./campaign-status.md).

---

## Key libraries

| Path | Responsibility |
|---|---|
| `lib/auth.ts` | Session + role gates |
| `lib/validation/*` | Shared validators |
| `lib/errors/*` | Safe client errors |
| `lib/logging/*` | Structured server logs |
| `lib/nameplates.ts` | Available-nameplate filter (optional group allow-list) |
| `lib/nameplate-groups.ts` | Group views, Unassigned partition, type catalog, Builder picker helpers |
| `lib/timeline.ts` | Timeline report model |
| `lib/pacing/*` | Math + rollups |
| `lib/pacing-sync/*` | Sheets import (read-only) |
| `lib/google/sheets-client.ts` | Write-capable Sheets + Drive client (Campaign Status sync) |
| `lib/campaign-status/sheet-*.ts`, `structure-diff.ts`, `summary.ts` | Sheet naming, layout/signature, diff, Summary projection, batched sync engine |
| `lib/dashboard-stats.ts` | Dashboard pure aggregations |
| `lib/campaign-visibility.ts` | Active / inactive / archived rules |

---

## Deployment shape

- App on Vercel (typical)
- Supabase hosted Postgres + Auth
- Env vars for Supabase + Google
- SQL migrations applied manually in Supabase

See [deployment.md](./deployment.md) and [release-process.md](./release-process.md).
