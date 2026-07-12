# Security

Security posture and policies for Work Tracker.

---

## Authentication

| Aspect | Implementation |
|---|---|
| Provider | Supabase Auth (email/password) |
| Session | Cookie-based via `@supabase/ssr` |
| Session refresh | `proxy.ts` → `lib/supabase/proxy.ts` on every request |
| Role storage | `profiles.role` enum (`admin` / `team`) |
| Authorization | Application-layer `requireAdmin()` / `requireUser()` in every server action |

**Defense in depth:** Protected layout re-checks auth even after proxy redirect.

---

## Authorization Model

| Operation | Required role |
|---|---|
| View dashboard, tracker, timeline, pacing | Any authenticated user |
| Update tracker statuses | Any authenticated user (`requireUser()`) |
| Build structures, save templates, sync pacing | `admin` (`requireAdmin()`) |
| Delete campaigns/nameplates | `admin` |

UI hides admin controls for team users, but server always re-verifies.

---

## Row-Level Security (RLS)

| Status | Detail |
|---|---|
| `profiles` | Users read/update own profile only |
| Part 2 libraries | Authenticated read |
| Campaigns | Authenticated read + insert |
| Tracker tables | Authenticated read + write |
| Pacing tables | Authenticated read; admin manage policies |

**Gap:** Most tables rely on application-layer auth, not full RLS. Hardening is planned.

The Supabase **service role key** is NOT used in application code. All access uses the anon key + user session.

---

## Secrets Management

### Environment variables

| Variable | Sensitivity | Exposure |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Low | Client-safe (public) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Low | Client-safe (public, RLS-protected) |
| `PACING_SPREADSHEET_ID` | Low | Server-only |
| `GOOGLE_APPLICATION_CREDENTIALS` | **High** | Server-only, file path |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | **High** | Server-only, inline JSON |
| `PACING_LIVE_SYNC_ENABLED` | Low | Server-only flag |

### File exclusions (`.gitignore`)

```
.env*
!.env.example
!.env.local.example
secrets/
*-service-account*.json
google-credentials.json
```

### Local secrets

`secrets/google-service-account.json` exists locally for development. It is **gitignored** and **not tracked** by git. Verified at handoff.

**Recommendation:** Rotate the service account key if it was ever shared in chat or committed accidentally.

---

## Security Review (Handoff Snapshot)

### ✅ Passed

| Check | Result |
|---|---|
| Secrets tracked in git | None — `secrets/` gitignored |
| `.env.local` tracked in git | No |
| API keys in source code | None found |
| Hardcoded passwords | None found |
| Service account in committed files | None (only in gitignored `secrets/`) |
| `.env.example` uses placeholders | Yes |
| Server actions verify auth | Yes — pattern enforced |
| Pacing credentials server-only | Yes — `import "server-only"` in sync modules |

### ⚠️ Warnings

| Issue | Severity | Recommendation |
|---|---|---|
| Local `secrets/google-service-account.json` contains real private key | Medium | Ensure gitignore holds; rotate key periodically |
| Partial RLS — app-layer auth is primary | Medium | Implement full RLS per table |
| `PACING_SPREADSHEET_ID` default in code comments | Low | Acceptable — it's a shared team workbook ID, not a secret |
| No Content Security Policy headers | Low | Consider adding in `next.config.ts` for production |
| No rate limiting on server actions | Low | Consider for sync endpoint if abused |

### ❌ Not found (good)

- No committed API keys
- No tokens in documentation (placeholders only)
- No passwords in source
- No Supabase service role key in codebase

---

## Google Sheets Security

- Service account has **Viewer** access to the pacing spreadsheet only
- Sync is read-only from Sheets → Supabase (no write-back)
- Credentials never sent to client
- Validation endpoint is admin-only

---

## Supabase Security

- Anon key is safe for client use (RLS + auth policies apply)
- User provisioning is manual (no public signup)
- No self-assignment of admin role (no public insert policy on profiles)
- Schema changes require manual SQL Editor access (no auto-migrate attack surface)

---

## Deployment Security Checklist

- [ ] All secrets in Vercel environment variables (not in code)
- [ ] `GOOGLE_SERVICE_ACCOUNT_JSON` set as encrypted env var on Vercel
- [ ] `PACING_LIVE_SYNC_ENABLED` only `true` in production after validation
- [ ] Supabase service role key NOT in any env var exposed to Next.js
- [ ] HTTPS enforced (Vercel default)
- [ ] Review Supabase Auth settings (password policy, session duration)

---

## Incident Response

If credentials are exposed:
1. Rotate Google service account key in GCP Console
2. Update `GOOGLE_SERVICE_ACCOUNT_JSON` or replace `secrets/` file
3. Regenerate Supabase anon key if compromised (unlikely — RLS protects)
4. Review `pacing_sync_runs` audit log for unauthorized syncs
5. Review `campaign_tracker_history` for unauthorized status changes

---

## Full Security Report

Detailed findings: [knowledge/security-review.md](./knowledge/security-review.md)
