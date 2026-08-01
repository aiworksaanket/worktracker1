# Deployment

Production deployment guide for WorkTracker360. The typical target is **Vercel** with **Supabase** as the database and auth provider.

Also read: [release-process.md](./release-process.md) (merge, tags, rollback) · [BRAIN.md](./BRAIN.md)

---


## Environment Variables

### Supabase (required)

| Variable | Scope | Source |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase Dashboard → Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase Dashboard → Settings → API |

Copy from `.env.example` → `.env.local` for local development.

### Pacing / Google Sheets (required for pacing sync)

| Variable | Scope | Source |
|---|---|---|
| `PACING_SPREADSHEET_ID` | Server | Google Sheet URL: `/d/<ID>/edit` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Server | Local file path (dev only) |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Server | Inline JSON string (Vercel) |
| `PACING_LIVE_SYNC_ENABLED` | Server | `"true"` after validation passes |

---

## Google Credentials Setup

### 1. Create service account

1. Google Cloud Console → IAM → Service Accounts
2. Create account with Sheets API enabled
3. Download JSON key

### 2. Share spreadsheet

Share the pacing workbook with the service account email (Viewer access).

### 3. Local development

```bash
# Store key at (gitignored):
secrets/google-service-account.json

# In .env.local:
GOOGLE_APPLICATION_CREDENTIALS=secrets/google-service-account.json
PACING_SPREADSHEET_ID=1h0GVJkjMBWnLnNBauBU9TlUPpQReGr_gc6TRqmbvPZA
PACING_LIVE_SYNC_ENABLED=true
```

### 4. Vercel production

```bash
# Minify JSON to single line, set as env var:
GOOGLE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}

PACING_SPREADSHEET_ID=1h0GVJkjMBWnLnNBauBU9TlUPpQReGr_gc6TRqmbvPZA
PACING_LIVE_SYNC_ENABLED=true
```

Do **not** commit credentials. `secrets/` is gitignored.

---

## Supabase Setup

### Project

- **Project ref:** `puvkcziwfrulxzugtoys`
- **Name:** Worktracker

### Schema migration

1. Open Supabase SQL Editor
2. Paste contents of `supabase/schema.sql` (or append new blocks from the bottom)
3. Run manually — there is no migration runner

The schema file is idempotent (`IF NOT EXISTS`). Safe to re-run additive blocks.

### User provisioning

1. Create user in Supabase Auth → Users
2. Insert matching profile:

```sql
INSERT INTO public.profiles (id, full_name, role)
VALUES ('<auth-user-uuid>', 'Jane Doe', 'admin');
```

Roles: `admin` (full access) or `team` (tracker only).

### Seed data

Global libraries (tactics, languages, nameplates) and campaign types are configured through the app UI or manual SQL inserts. The pacing module seeds `pacing_views` with ITTT July via schema SQL.

---

## Vercel Deployment

### Build

```bash
npm run build
```

Next.js 16 App Router with server actions. No special build config required.

### Deploy steps

1. Connect GitHub repo to Vercel
2. Set environment variables (Supabase + Google)
3. Deploy
4. Verify `/login` works
5. Run pacing validation from admin UI

### Proxy layer

`proxy.ts` at project root handles session refresh (Next.js 16 proxy, formerly middleware). Runs on every matched request in nodejs runtime.

---

## Production Checklist

### Before first deploy

- [ ] Supabase project created with schema applied
- [ ] At least one admin user provisioned
- [ ] Global libraries seeded (tactics, languages, nameplates)
- [ ] Campaign types configured in DB
- [ ] `NEXT_PUBLIC_SUPABASE_*` env vars set on Vercel
- [ ] Google service account created and sheet shared
- [ ] `PACING_SPREADSHEET_ID` set
- [ ] `GOOGLE_SERVICE_ACCOUNT_JSON` set on Vercel

### Before enabling pacing sync

- [ ] Run "Validate Connection" in Pacing UI — all 4 worksheets pass
- [ ] Column mapping shows all required + recommended columns found
- [ ] Set `PACING_LIVE_SYNC_ENABLED=true`
- [ ] Run first manual sync — verify row counts match sheet
- [ ] Confirm KPI cards show real data (not empty state)

### Ongoing

- [ ] Schema changes applied manually after each `schema.sql` update
- [ ] Documentation updated in `/docs/` after feature changes
- [ ] `npx tsc --noEmit` passes before deploy

---

## Security Considerations

| Area | Current state | Recommendation |
|---|---|---|
| Auth | Supabase cookie-based sessions | Keep anon key public-only; never expose service role key |
| Authorization | Application-layer `requireAdmin()` | Planned: full Supabase RLS hardening |
| Google credentials | Server-only env vars | Rotate service account keys periodically |
| Pacing RLS | Admin manage policies on pacing tables | Extend to all tables |
| Server actions | Re-verify auth on every call | Never trust client-sent roles |
| Secrets | `secrets/` gitignored | Use Vercel env vars in production |

### Service role key

The Supabase **service role key** bypasses RLS. It is NOT used in the application code. All access goes through the anon key + user session. Keep the service role key out of the codebase and client bundles.

---

## Migration Process

Work Tracker does not use automated migrations. Process:

1. Write additive SQL at the bottom of `supabase/schema.sql`
2. Test locally if possible (Supabase local or staging)
3. Document in the LIVE DB DRIFT LOG at the top of `schema.sql`
4. Apply manually in Supabase SQL Editor (production)
5. Update `types/database.ts` if new columns/tables added
6. Update relevant `/docs/` files

### Rollback

No automated rollback. Keep backup of previous schema state. Additive changes rarely need rollback. Destructive changes are prohibited by project policy.

---

## Secrets Management

| Secret | Storage | Rotation |
|---|---|---|
| Supabase anon key | Vercel env (public) | Regenerate in Supabase if compromised |
| Google service account JSON | Vercel env / local file | Rotate in GCP, update env |
| Supabase service role | Supabase dashboard only | Never in app code |

---

## Backups

- **Supabase:** Enable Point-in-Time Recovery (PITR) on production plan
- **Google Sheet:** Version history in Google Sheets (source of truth for pacing raw data)
- **Code:** Git repository is the source of truth for application logic
- **Schema:** `supabase/schema.sql` is the canonical DB structure

### Recovery scenarios

| Scenario | Recovery |
|---|---|
| Bad pacing sync | Re-sync from Google Sheet (source of truth) |
| Accidental tracker status change | History table has full audit trail |
| Schema drift | Reconcile against `schema.sql` LIVE DB DRIFT LOG |
| Lost campaign data | Restore from Supabase backup |

---

## Local Development

```bash
# Install dependencies
npm install

# Copy env template
cp .env.example .env.local
# Fill in Supabase + Google credentials

# Start dev server
npm run dev

# Validate pacing connection (optional)
npm run pacing:validate

# Type check
npx tsc --noEmit

# Lint
npm run lint
```

Dev server runs at `http://localhost:3000`. Proxy redirects `/` to `/dashboard`.
