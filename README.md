# WorkTracker360

Internal campaign operations platform for Toyota Canada’s digital advertising team.

Replaces spreadsheets for:

- Building campaign structures  
- Tracking Pending → Live execution  
- Generating Timeline status reports  
- Dashboard progress  
- Budget pacing from Google Sheets  

---

## Features

| Feature | Description |
|---|---|
| Campaign Builder | Types, regions, variants, generate structures |
| Tracker | Drag-and-drop status board + go-live dates |
| Timeline | Read-only client report generator |
| Dashboard | Active-campaign progress KPIs |
| Pacing | Sheets sync for ITTT / Newcomer / Part Service |
| Security hardening | Headers, validation, logging, DB integrity locks |

---

## Tech stack

- **Next.js 16.2.12** (App Router) + React 19 + TypeScript  
- Tailwind CSS 4 + shadcn/ui  
- Supabase Auth + Postgres  
- Google Sheets API (`googleapis`) for pacing  
- Deployed typically on **Vercel**

---

## Screenshots

> _Add screenshots here when available:_  
> `docs/assets/dashboard.png` · `docs/assets/tracker.png` · `docs/assets/timeline.png`

---

## Quick start

```bash
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
# http://localhost:3000
```

Login requires a Supabase Auth user **and** a matching `profiles` row.

Full setup: [docs/installation.md](docs/installation.md)

---

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon key |
| `PACING_SPREADSHEET_ID` | For pacing | Spreadsheet ID |
| `GOOGLE_APPLICATION_CREDENTIALS` or `GOOGLE_SERVICE_ACCOUNT_JSON` | For pacing | Service account |
| `PACING_LIVE_SYNC_ENABLED` | For pacing sync | `true` after validation |

See [`.env.example`](.env.example). **Never** put the Supabase service role key in this app.

---

## Database setup

Schema: `supabase/schema.sql`  
Migrations: `supabase/migrations/` (apply in Supabase SQL Editor)

Guide: [docs/supabase.md](docs/supabase.md) · [docs/database.md](docs/database.md)

---

## Authentication

Supabase email/password. Manual provisioning. Details: [docs/authentication.md](docs/authentication.md)

---

## Common commands

```bash
npm run dev          # develop
npm run build        # production build
npx tsc --noEmit     # types
npm run lint         # eslint
npm audit --omit=dev # production advisories
```

---

## Folder structure (short)

```
app/(protected)/   # pages + Server Actions
components/        # UI
lib/               # business logic, validation, pacing
supabase/          # schema + migrations
docs/              # documentation
proxy.ts           # session gate
```

Full map: [docs/project-structure.md](docs/project-structure.md)

---

## Documentation

| Start | Link |
|---|---|
| **AI / team brain** | [docs/BRAIN.md](docs/BRAIN.md) |
| Docs index | [docs/README.md](docs/README.md) |
| Getting started | [docs/getting-started.md](docs/getting-started.md) |
| Developer guide | [docs/developer-guide.md](docs/developer-guide.md) |
| User guide | [docs/user-guide.md](docs/user-guide.md) |
| Plain English (anyone) | [docs/plain-english/README.txt](docs/plain-english/README.txt) |
| Security | [docs/security.md](docs/security.md) |
| Release / rollback | [docs/release-process.md](docs/release-process.md) |
| Troubleshooting | [docs/troubleshooting.md](docs/troubleshooting.md) |

---

## Deployment

Typical: push `main` → Vercel.  
Set env vars in the host. Apply SQL migrations in Supabase separately.

[docs/deployment.md](docs/deployment.md) · [docs/release-process.md](docs/release-process.md)

---

## Troubleshooting

See [docs/troubleshooting.md](docs/troubleshooting.md).

---

## License

Private — internal Toyota Canada tool.
