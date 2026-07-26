# Logging & Error Handling Strategy

Phase 3 of security hardening. **No external log vendor yet** — server logs are structured JSON on stdout/stderr (Vercel / host capture).

---

## Standard action result

```ts
type ActionResult =
  | { ok: true; id?: string }
  | { ok: false; error: string }; // always user-safe
```

| Kind | Client `error` | Server log |
|---|---|---|
| Validation | Specific message (e.g. “Name is required.”) | Optional |
| Permission | `AuthorizationError` message | Not required |
| Database / unexpected | Mapped friendly text | Full PostgREST/Error via `logServerError` |

Helpers: `lib/errors/action-result.ts`, `lib/errors/map-db-error.ts`, `lib/logging/server-log.ts`.

---

## Structured log fields

Every server log line should include when available:

| Field | Purpose |
|---|---|
| `ts` | ISO timestamp |
| `level` | `info` \| `warn` \| `error` |
| `action` | Stable name (`createCampaignType`, `syncPacingView`, …) |
| `userId` | Authenticated user (when known) |
| `campaignId` / `campaignTypeId` / `viewSlug` | Entity scope |
| `success` | Boolean |
| `errorCode` | Postgres / PostgREST code |
| `error` | Technical payload (message, details, hint; stack in non-prod) |
| `meta` | Extra non-sensitive context |

Example sink upgrade later: send the same object to Datadog / Axiom / OpenTelemetry without changing call sites.

---

## What to log

**Required (production)**

- Failed Server Actions / DB mutations (`failFromDb`, `toCaughtActionFailure`)
- Pacing sync failures (also persisted on `pacing_sync_runs.error_message`)
- Dashboard data-load failures that degrade the page

**Development only**

- Tracker client `console.error` (gated with `NODE_ENV !== "production"`)
- CLI scripts under `scripts/` (stdout for operators)

**Removed / avoided**

- Client `console.info` for campaign-type copy diagnostics
- Dashboard aggregation `console.info` on every page load
- Returning raw `error.message` / Postgres constraint text to the browser

---

## Recommended future call sites

| Action | Extra fields |
|---|---|
| Tracker status save (when moved to Server Action) | `userId`, item ids count, success |
| `generateStructures` | `campaignId`, structure count |
| `syncPacingView` | `userId`, `viewSlug`, rows upserted |
| Login failures | Rate / IP (via Supabase Auth / edge) — not in app yet |

Do **not** log passwords, service-account JSON, or full spreadsheet cell payloads.
