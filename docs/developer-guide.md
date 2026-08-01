# Developer Guide

Complete engineering guide for WorkTracker360.

---

## 1. Start the project

See [getting-started.md](./getting-started.md) and [installation.md](./installation.md).

Minimum loop:

```bash
npm install
cp .env.example .env.local   # fill Supabase keys
npm run dev
npx tsc --noEmit
npm run build
```

---

## 2. How requests flow

Read [architecture.md](./architecture.md).

Short version: **Browser → proxy → protected layout → page/UI → Server Action → validation → Supabase → Postgres**.

---

## 3. Authentication & authorization

- Auth: [authentication.md](./authentication.md)  
- Authz: [authorization.md](./authorization.md)  
- Always call `requireUser()` / `requireAdmin()` inside actions.

**Do not** lock operational features to admin unless product asks.

---

## 4. Server Actions & validation

- Inventory: [server-actions.md](./server-actions.md)  
- Validators: [validation.md](./validation.md)  
- Errors/logging: [knowledge/logging.md](./knowledge/logging.md)

Pattern: validate → mutate → `revalidatePath` → `{ ok: true }`.

---

## 5. Supabase usage

- Prefer server client in actions (`lib/supabase/server.ts`).  
- Never ship service role key to Next.js.  
- Manual SQL migrations — [supabase.md](./supabase.md).

---

## 6. Feature how-tos

| Feature | Doc | Key entry points |
|---|---|---|
| Tracker saves | [tracker.md](./tracker.md) | `tracker/actions.ts` |
| Campaign create / generate | [campaign-builder.md](./campaign-builder.md) | `campaigns/actions.ts` |
| Timeline | [timeline.md](./timeline.md) | `timeline/actions.ts` (read-only) |
| Pacing sync | [pacing.md](./pacing.md) | `pacing/actions.ts`, `lib/pacing-sync` |
| Dashboard | [dashboard.md](./dashboard.md) | `dashboard-stats.ts` |

---

## 7. Adding a feature (checklist)

1. Read [BRAIN.md](./BRAIN.md) + [business-rules.md](./business-rules.md)  
2. Prefer Server Action for writes  
3. Add validators in `lib/validation`  
4. Use `failFromDb` / `toCaughtActionFailure`  
5. Update types if schema changes  
6. Add SQL migration + update `schema.sql` if needed  
7. Update docs (BRAIN + module doc)  
8. Run `tsc` + `build`

---

## 8. SQL migrations

```bash
# create a new file manually:
# supabase/migrations/YYYYMMDDHHMMSS_short_name.sql
```

Rules:

- Idempotent when possible (`if exists`, `drop … if exists`)  
- Safe abort if data invalid (see status CHECK migration)  
- Apply in Supabase SQL Editor  
- Never invent automatic deploy migrations unless the team adopts CLI later  

---

## 9. Debugging tips

| Problem | Where to look |
|---|---|
| Redirect to login | proxy + env Supabase keys + profiles row |
| Action returns generic error | Server logs (JSON) + `failFromDb` mapping |
| Generate fails | Structure unique keys / prune confirm / archived status |
| Sync fails | `PACING_LIVE_SYNC_ENABLED`, SA JSON, sheet sharing, in-progress run |
| Types fail | `types/database.ts` vs query select shapes |

---

## 10. Deploy & release

- [deployment.md](./deployment.md)  
- [release-process.md](./release-process.md) (tags + rollback)

---

## Common mistakes

1. Writing tracker history from application code  
2. Averaging pacing percentages  
3. Counting `approval_pending` as done  
4. Mutating data inside Timeline  
5. Trusting client-only validation  
6. Putting service role key in the web app  
7. Changing `profiles.role` from the browser (blocked — use SQL Editor)  
8. Forgetting to update docs after behavior changes  
