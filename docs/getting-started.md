# Getting Started

Welcome to WorkTracker360. This guide gets a new developer productive quickly.

---

## What you need

- Node.js 20+ (22 works)
- npm
- Access to the team Supabase project
- (Optional) Google service account JSON for pacing sync

---

## Install and run (5 minutes)

```bash
git clone <repo-url>
cd worktracker
npm install
cp .env.example .env.local
# Edit .env.local — at minimum set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You should land on login (or dashboard if already signed in).

---

## First login

1. Ask an admin to create your user in **Supabase → Authentication → Users**.
2. Ask them to insert a matching row in `profiles` (same UUID, name, role).
3. Sign in at `/login` with email + password.

There is **no self-signup**.

Example profile insert (SQL Editor):

```sql
insert into public.profiles (id, full_name, role)
values ('<auth-user-uuid>', 'Jane Doe', 'admin');
```

---

## Useful commands

| Command | Purpose |
|---|---|
| `npm run dev` | Local development |
| `npm run build` | Production build |
| `npm start` | Run production build |
| `npx tsc --noEmit` | Typecheck |
| `npm run lint` | ESLint |
| `npm audit --omit=dev` | Production dependency audit |
| `npm run pacing:validate` | CLI Sheets connection check (needs creds; may need Next runtime for `server-only`) |

---

## What to read next

1. [BRAIN.md](./BRAIN.md) — how the system fits together  
2. [business-rules.md](./business-rules.md) — rules you must not break  
3. [developer-guide.md](./developer-guide.md) — deeper engineering guide  
4. Module doc for the area you will touch  

---

## Common first-day problems

| Symptom | Likely cause |
|---|---|
| Redirect loop / always login | Wrong Supabase URL/anon key, or no `profiles` row |
| Blank page in IDE browser | Dev origins — see `next.config.ts` `allowedDevOrigins` |
| Pacing sync disabled | `PACING_LIVE_SYNC_ENABLED` not `true`, or credentials missing |
| Build fails on types | Run `npx tsc --noEmit` and fix reported files |

More: [troubleshooting.md](./troubleshooting.md)
