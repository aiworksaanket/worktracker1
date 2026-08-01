# Security

Security posture for WorkTracker360 as of the security-hardening release on `main`.

---

## Threat model (internal tool)

| Assumption | Meaning |
|---|---|
| Users are trusted teammates | Broad operational access is intentional |
| No public signup | Accounts are provisioned manually |
| Network is HTTPS in production | Vercel / TLS termination |
| Compromised teammate account | Can mutate shared operational data — accepted for this product |

We optimize for **integrity**, **safe errors**, **dependency hygiene**, and **blocking privilege escalation** — not for multi-tenant SaaS isolation.

---

## Authentication

- Supabase Auth email/password
- Cookie sessions via `@supabase/ssr`
- `proxy.ts` refreshes session and blocks anonymous access to app routes
- Protected layout re-checks profile

See [authentication.md](./authentication.md).

---

## Authorization

- `requireUser()` / `requireAdmin()` in Server Actions
- UI gating is convenience only
- **Intentional:** any authenticated user may update tracker and sync pacing
- **Locked:** `profiles.role` cannot be changed from an application session

See [authorization.md](./authorization.md).

---

## Validation

Major writes go through Server Actions + `lib/validation/*`.  
See [validation.md](./validation.md).

---

## HTTP security headers

Configured in `next.config.ts` for all routes:

| Header | Notes |
|---|---|
| Content-Security-Policy | Practical CSP; `'unsafe-inline'`/`'unsafe-eval'` needed for Next hydration |
| X-Frame-Options | `DENY` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| Permissions-Policy | Camera/mic/geo/payment disabled |
| Strict-Transport-Security | **Production only** |

Sheets/googleapis are server-side — not required in browser CSP `connect-src` (except Supabase).

---

## Dependencies

| Item | Status |
|---|---|
| Next.js | **16.2.12** |
| Overrides | `postcss`, `sharp`, `gaxios` |
| `npm audit --omit=dev` | Target: **0** vulnerabilities |

`shadcn` is a **devDependency** (CLI tooling).

---

## Secrets

| Secret | Where |
|---|---|
| Supabase anon key | `NEXT_PUBLIC_*` (expected) |
| Google service account | Server-only env / `secrets/` (gitignored) |
| Service role key | **Must not** be in the Next.js app |

---

## Database integrity controls

| Control | Why |
|---|---|
| Role change trigger | Stop privilege escalation via `profiles` UPDATE |
| Tracker status CHECK | Stop garbage status strings |
| Unique constraints | Prevent duplicate names/codes |
| History trigger | Audit trail on status changes |

---

## Known trade-offs

1. **Operational access is wide** — intentional product model.
2. **CSP is not nonce-strict** — practical for Next without a nonce pipeline.
3. **RLS is partial** — app-layer checks are required.
4. **History is not fully append-only** — admin delete paths exist for cascades.
5. **Pacing sync is not admin-only** — intentional; in-progress guard exists, no per-user rate limit.

---

## Historical notes

Older handoff docs (`docs/knowledge/security-review.md`) may claim sync is admin-only or that headers are missing. Prefer **this file** and [BRAIN.md](./BRAIN.md).
