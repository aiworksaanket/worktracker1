# PROJECT_RULES.md — Engineering Rules

> Every developer and AI engineer working on Work Tracker must follow these rules. They encode real business requirements and architectural decisions.

---

## 1. Read Before You Code

1. Read [docs/START_HERE.md](docs/START_HERE.md) and [docs/brain.md](docs/brain.md)
2. Read [docs/business-rules.md](docs/business-rules.md) for the module you are touching
3. Read the relevant module doc in `docs/modules/` or `docs/flows/`
4. Verify your understanding against the actual implementation — do not assume

---

## 2. Never Change Business Logic Without Approval

These rules are encoded in production code and reflect Toyota Canada operations requirements:

| Rule | Location |
|---|---|
| Progress = `live / total` (approval_pending is NOT done) | Tracker, Dashboard, Timeline |
| Social: `pending → approval_pending → live` | Tracker |
| Timeline is read-only (never mutates DB) | `timeline/actions.ts` |
| Tracker history is trigger-only (never write from app code) | `campaign_tracker_history` |
| Pacing: weighted `SUM(spent)/SUM(expected)` — never average % | `lib/pacing/calculate.ts` |
| Pacing thresholds: <90% under, 90–100% on, >100% over | `lib/pacing/status.ts` |
| Timeline region rules: PRA/PAC combined, CEN separate | `lib/timeline.ts` |
| Eastern Canada timezone for all dates | `CAMPAIGN_TZ = America/Toronto` |

**Do not change these without explicit business approval.**

---

## 3. Never Hardcode Business Logic in UI

- Calculations belong in `lib/` (e.g. `dashboard-stats.ts`, `pacing/calculate.ts`, `timeline.ts`)
- Thresholds and constants belong in dedicated files (e.g. `pacing/status.ts`, `pacing/constants.ts`, `variants.ts`)
- UI components consume computed results — they do not define rules

---

## 4. Prefer Configuration Over Hardcoding

- Region hierarchies → `campaign_type_regions` table or `campaign-templates.ts` fallback
- Tactic display order → `TACTIC_DISPLAY_ORDER` in `lib/campaign-templates.ts`
- Pacing reporting regions → `ITTT_REPORTING_REGIONS` in `lib/pacing/constants.ts`
- Timeline region rules → `TIMELINE_REGION_RULES` in `lib/timeline.ts`

Do not duplicate these constants in components.

---

## 5. Keep Business Logic Separate from UI

```
lib/           → pure business logic, aggregation, calculations
app/           → routes, server actions, data loading
components/    → presentation and user interaction only
```

Server actions orchestrate: auth check → lib logic → Supabase → revalidate.

---

## 6. Preserve Timeline Business Rules

When modifying Timeline:
- Read [docs/timeline.md](docs/timeline.md) and [docs/flows/timeline-flow.md](docs/flows/timeline-flow.md)
- Do not change grouping rules (combined/separate/standalone) without approval
- Do not change date label logic ("Fully Live by" vs "onwards")
- Do not change title format or tactic label mapping
- Do not add DB mutations to timeline actions

---

## 7. Preserve Pacing Calculation Rules

When modifying Pacing:
- Read [docs/pacing.md](docs/pacing.md) and [docs/flows/pacing-sync-flow.md](docs/flows/pacing-sync-flow.md)
- Never import sheet-calculated columns (Pacing %, Days Completed, etc.)
- Always derive `flightEnd` from Went Live On + Total Flight Days − 1
- Always use weighted rollups, never average campaign percentages
- YouTube with empty Went Live On = `not_live`, excluded from KPIs

---

## 8. Authentication & Authorization

```typescript
// Every server action — auth FIRST
export async function someAction() {
  await requireAdmin(); // or requireUser()
  const supabase = await createClient();
  // ...
}
```

- UI role gating is UX only — never trust client-sent roles
- `requireAdmin()` for builder, generation, sync, template saves
- `requireUser()` for tracker status updates

---

## 9. Database Schema Rules

1. **Always additive** — append to `supabase/schema.sql`
2. **Always idempotent** — `IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`
3. **Never destructive** — no DROP TABLE, no DROP COLUMN
4. **Always provide DEFAULT** for new NOT NULL columns
5. **Apply manually** — paste into Supabase SQL Editor, never auto-migrate
6. Update `types/database.ts` when schema changes

---

## 10. UI Consistency

- Use existing design tokens from `app/globals.css` (red/black/grey palette)
- Use shadcn components from `components/ui/`
- Card pattern: `rounded-lg border border-border bg-card p-4 shadow-sm`
- Do not redesign pages without explicit approval and design reference
- New pages use protected layout with `AppSidebar`

---

## 11. Reuse Existing Components and Helpers

Before writing new code, check:

| Need | Use |
|---|---|
| Auth | `lib/auth.ts` |
| Variants | `lib/variants.ts` |
| Templates | `lib/templates.ts`, `lib/campaign-templates.ts` |
| Dashboard stats | `lib/dashboard-stats.ts` |
| Timeline | `lib/timeline.ts`, `lib/timeline-validation.ts` |
| Pacing | `lib/pacing/*` |
| Tactic ordering | `orderTactics()` from `lib/campaign-templates.ts` |

---

## 12. Server Action Patterns

- Co-locate with route: `app/(protected)/[module]/actions.ts`
- Return `{ ok: true } | { ok: false, error: string }`
- Call `revalidatePath()` after mutations
- Use `Promise.all()` for independent fetches in page loaders
- Use `unstable_noStore()` for pacing data (no stale cache)

---

## 13. Extend, Never Replace

- Add new columns/tables with defaults — do not replace existing structures
- Variant architecture example: `variant TEXT DEFAULT 'Regular'` — backward compatible
- Existing campaigns must continue working after any change

---

## 14. TypeScript Must Be Clean

Run `npx tsc --noEmit` after every change. Do not commit with TypeScript errors.

---

## 15. Update Documentation

After every significant feature or change:

| Change type | Update |
|---|---|
| New feature | Relevant `docs/modules/` or `docs/flows/` file |
| Business rule change | `docs/business-rules.md` |
| Schema change | `docs/database.md`, `supabase/schema.sql` drift log |
| Architecture change | `docs/architecture.md`, new ADR in `docs/decisions/` |
| Release | `docs/history/changelog.md`, `PROJECT_STATUS.md` |
| Status change | `PROJECT_CONTEXT.md` |

---

## 16. Do Not Auto-Delete or Auto-Refactor

- Do not remove files without explicit approval
- Do not refactor modules as part of unrelated tasks
- Repository health recommendations are in `docs/knowledge/repository-health.md` — review before acting

---

## 17. Secrets

- Never commit `.env.local`, `secrets/`, or service account JSON
- Never log credentials or paste real keys in documentation
- Use `.env.example` as the template — placeholder values only

---

## 18. Testing Expectations

There is no automated test suite today. When adding tests:
- Test business logic in `lib/` (pure functions)
- Do not test trivial UI rendering
- Priority: pacing calculations, timeline grouping, dashboard aggregation, template resolution
