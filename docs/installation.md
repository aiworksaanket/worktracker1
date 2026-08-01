# Installation

## Prerequisites

- macOS or Linux (Windows WSL is fine)
- Node.js 20+
- npm 10+
- Git

---

## 1. Clone and install packages

```bash
git clone https://github.com/aiworksaanket/worktracker1.git
cd worktracker
npm install
```

---

## 2. Environment variables

```bash
cp .env.example .env.local
```

### Required (app boots / login works)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon (public) key |

### Required for pacing sync

| Variable | Description |
|---|---|
| `PACING_SPREADSHEET_ID` | Google Spreadsheet ID |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account JSON (local) **or** |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Inline JSON string (Vercel) |
| `PACING_LIVE_SYNC_ENABLED` | `true` only after connection validation |

**Never** put `SUPABASE_SERVICE_ROLE_KEY` in the Next.js app. It bypasses RLS.

Details and comments: root [`.env.example`](../.env.example).

---

## 3. Local Google credentials (pacing)

1. Create a Google Cloud service account.
2. Download JSON → store as `secrets/google-service-account.json` (gitignored).
3. Share the pacing spreadsheet with the service account email as **Viewer**.
4. Set `GOOGLE_APPLICATION_CREDENTIALS=secrets/google-service-account.json`.

---

## 4. Database

Schema lives in `supabase/schema.sql`.  
Migrations live in `supabase/migrations/` and are applied **manually** in the Supabase SQL Editor (this project does not auto-migrate on deploy).

For a fresh environment, apply `schema.sql` (or restore from an existing project backup), then apply any newer files under `migrations/` in timestamp order.

Recent integrity migrations:

- `20260726091500_lock_profile_role.sql`
- `20260726091600_tracker_status_check.sql`

See [supabase.md](./supabase.md).

---

## 5. Create your user

1. Supabase Dashboard → Authentication → Add user  
2. SQL Editor → insert `profiles` row with the same `id`  
3. Log in at `/login`

---

## 6. Verify

```bash
npm run dev
# open http://localhost:3000/login
npx tsc --noEmit
npm run build
```
