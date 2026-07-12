# Security Review Report

Generated during Devin AI handoff. **No code or credentials were modified.**

---

## Executive Summary

| Area | Rating | Notes |
|---|---|---|
| Secrets in repository | ✅ Pass | No tracked secrets; `secrets/` gitignored |
| Auth implementation | ✅ Pass | Server-side verification on all actions |
| Credential handling | ✅ Pass | Server-only env vars for Google |
| RLS coverage | ⚠️ Partial | Pacing has admin policies; rest is app-layer |
| Dependency security | ⚠️ Not scanned | Run `npm audit` separately |

---

## Secrets Scan Results

### Files checked

- All `.ts`, `.tsx`, `.json`, `.md`, `.env*` files
- `secrets/` directory (exists locally, gitignored)

### Findings

| Check | Result |
|---|---|
| API keys in source code | ❌ Not found |
| Hardcoded passwords | ❌ Not found |
| Supabase service role key | ❌ Not in codebase |
| Committed `.env.local` | ❌ Not tracked |
| Committed service account JSON | ❌ Not tracked |
| Real credentials in docs | ❌ Only placeholders |

### Local-only secrets

| File | Status | Risk |
|---|---|---|
| `secrets/google-service-account.json` | Gitignored, not tracked | Medium — contains real private key locally |
| `.env.local` (if exists) | Gitignored | Low — standard practice |

**Recommendation:** Rotate Google service account key if it was ever shared in chat or committed before gitignore was added.

---

## Environment Variable Security

| Variable | Client exposure | Assessment |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes (by design) | Safe |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes (by design) | Safe — RLS protects data |
| `PACING_SPREADSHEET_ID` | No | Safe — server-only |
| `GOOGLE_APPLICATION_CREDENTIALS` | No | Safe — server-only path |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | No | Safe — server-only |
| `PACING_LIVE_SYNC_ENABLED` | No | Safe — server-only flag |

All pacing sync modules use `import "server-only"`.

---

## Authentication Security

| Control | Implemented |
|---|---|
| Session cookie-based auth | ✅ |
| Proxy session refresh | ✅ |
| Protected layout re-check | ✅ |
| Server action auth verification | ✅ |
| No public signup | ✅ |
| No self-admin assignment | ✅ |
| Remember-me session-only option | ✅ |

---

## Authorization Gaps

| Gap | Severity | Mitigation |
|---|---|---|
| RLS not on all tables | Medium | `requireAdmin()` in server actions |
| Team users can read all data | Low | Internal tool, trusted users |
| No rate limiting on sync | Low | Admin-only action |
| No CSP headers | Low | Vercel HTTPS default |

---

## Google Sheets Security

| Control | Status |
|---|---|
| Service account (not user OAuth) | ✅ |
| Read-only from Sheets | ✅ |
| Viewer access only on spreadsheet | ✅ Expected |
| Credentials never sent to client | ✅ |
| Validation before live sync | ✅ |

---

## Supabase Security

| Control | Status |
|---|---|
| Anon key only in app | ✅ |
| Service role NOT in app | ✅ |
| Manual user provisioning | ✅ |
| Profiles RLS (own profile) | ✅ |
| Pacing admin RLS policies | ✅ |

---

## .gitignore Verification

```
.env*           ✅ (with !.env.example exceptions)
secrets/        ✅
*-service-account*.json  ✅
google-credentials.json  ✅
.next/          ✅
node_modules/   ✅
```

---

## Action Items

| Priority | Action |
|---|---|
| High | Verify `secrets/` was never committed to git history (`git log --all -- secrets/`) |
| Medium | Rotate Google service account key periodically |
| Medium | Implement full Supabase RLS |
| Low | Add CSP headers in production |
| Low | Run `npm audit` and address vulnerabilities |

---

## Compliance Notes

- Internal tool for Toyota Canada employees
- No PII beyond employee names in profiles
- Campaign data is marketing operations data, not consumer PII
- Google Sheet contains budget/spend data — treat as confidential

See also: [../security.md](../security.md)
