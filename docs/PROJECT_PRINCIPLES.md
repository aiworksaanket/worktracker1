# Project Principles

These principles govern every change to WorkTracker. They were established through the real decisions made building this system and must be followed by any developer or AI assistant.

---

## 1. Campaign Builder is the Source of Truth

The Campaign Type template (stored in `campaign_type_regions`, `campaign_type_region_languages`, `campaign_type_region_tactic_nameplates`) is the authoritative definition of what a campaign should contain.

Generated structures and tracker items are downstream products of the template. They should never contradict the template that created them.

---

## 2. Generation is a Reconciliation, Not Purely Additive

`generateCampaignStructures()` reconciles the database with the current builder configuration:
- **Adds** new structures and tracker items for regions/nameplates/languages newly in the config.
- **Deletes** tracker items and their history for structures, nameplates, or languages removed from the config.

This means regenerating after team members have started work will permanently delete their tracker progress and timeline history for any removed rows. A confirmation dialog is shown before every generate/update action to make this clear.

**Do not call `generateCampaignStructures()` silently. Always confirm with the user first.**

---

## 3. Tracker History Write Rules

`campaign_tracker_history` rows are **created** only by the `log_tracker_status_change` Postgres trigger (which runs on every `campaign_tracker_items` status UPDATE). No application code ever INSERT or UPDATE history rows.

During admin-initiated structure regeneration, history rows for **deleted** tracker items are removed by the pruning logic in `lib/region-structure-cleanup.ts` and `lib/sync-campaign-structure.ts`. This is intentional — orphaned history for non-existent tracker items would break Timeline and Dashboard aggregation.

The RLS policy on `campaign_tracker_history` enforces this:
- `SELECT`: authenticated users
- `INSERT`: **no policy** (trigger inserts bypass RLS and always succeed)
- `DELETE`: admin only (used only during structure pruning)
- `UPDATE`: **no policy** (blocked)

**Never add direct INSERT or UPDATE to `campaign_tracker_history` from application code.**

---

## 4. Timeline is Read-Only

The Timeline server action `generateTimeline()` reads data and returns a report. It does not write to any table.

**Never add mutations to timeline actions.**

---

## 5. Server Actions Always Re-Verify Auth

Every server action must call `requireAdmin()` or `requireUser()` from `lib/auth.ts` as its first line. UI-level role gating is for UX only — it can be bypassed. Server-side verification cannot.

```typescript
// Correct pattern
export async function someAction(input: Input) {
  await requireAdmin(); // Always first
  const supabase = await createClient();
  // ...
}
```

---

## 6. The Database Schema is Manually Applied

`supabase/schema.sql` is never auto-migrated. All changes must be:
- Appended to the bottom of the file
- Written as additive, idempotent SQL (`ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`)
- Tested locally, then pasted into the Supabase SQL editor manually

**Never drop columns, tables, or constraints. Only add.**

---

## 7. Extend, Never Replace

When adding new features, prefer adding new columns, new tables, or new optional fields with defaults. Do not replace existing data structures.

The variant architecture is a good example: `variant TEXT NOT NULL DEFAULT 'Regular'` was added to two tables. Existing rows were not migrated — the DEFAULT handled them automatically.

---

## 8. Backward Compatibility is Non-Negotiable

Existing campaigns, campaign types, and tracker items must continue to work after any change. New features must degrade gracefully for existing data.

---

## 9. Progress = Live / Total

Completion percentage is always: `live / total`. The `approval_pending` status is not counted as done. This is a business rule — do not change it.

---

## 10. Social Tactic is Special

Social is the only tactic that:
- Has the `approval_pending` intermediate status
- Has variant sub-types (Regular, Animated, Video, Carousel)

All other tactics go directly `pending → live` and only use `variant = 'Regular'`.

This special handling exists in multiple places. Whenever touching Social-related code, check `lib/variants.ts` first.

---

## 11. Templates Are DB-First with In-Code Fallback

`lib/templates.ts` checks the DB first. If no template rows exist for a campaign type, it falls back to `lib/campaign-templates.ts`. The fallback is temporary — it exists only until every type is configured in the DB.

**Do not add new in-code templates.** Configure new campaign types in the DB instead.

---

## 12. Do Not Redesign Pages Without Approval

The visual design, layout structure, and navigation are not to be changed unless the user explicitly requests it with a design reference. Previous sessions have shown that unsolicited redesigns cause confusion and regressions.

---

## 13. Do Not Change Business Logic Without Approval

Calculations, status transitions, history recording, and report formatting encode real business requirements from Toyota Canada's marketing operations team. Changes here require explicit approval with clear business justification.

---

## 14. Reuse Existing Helpers

Before writing new utility code, check:
- `lib/auth.ts` — auth helpers
- `lib/variants.ts` — variant constants and helpers
- `lib/campaign-templates.ts` — tactic ordering + region grouping
- `lib/dashboard-stats.ts` — all dashboard aggregations
- `lib/timeline.ts` — timeline report model

Do not duplicate logic that already exists.

---

## 15. TypeScript Must Be Clean

After every change, `npx tsc --noEmit` must exit with code 0. Never commit with TypeScript errors.

---

## 16. Minimize Client State

Prefer server data fetching over client state. Only use `useState` / `useMemo` for UI interactions (drag-and-drop, tab selection, filters). Never store canonical business data in client state.

---

## 17. Parallel Fetches in Server Components

All independent data fetches must be parallelized with `Promise.all()`. Never write sequential awaits for independent queries.

---

## 18. Tactic Display Order is a Global Constant

`TACTIC_DISPLAY_ORDER` in `lib/campaign-templates.ts` defines the canonical tactic UI order. Do not hardcode tactic ordering in components — always use `orderTactics()`.

---

## 19. Region Names Are Plain Text

Regions are stored as plain text strings in `campaign_structures.region_name`. There is no FK to the `regions` table. This is intentional — it allows flexibility in how campaigns reference regions without being constrained by the library.

Do not add a FK from `campaign_structures.region_name` to `regions.name` without understanding this trade-off.

---

## 20. Documentation Must Evolve with the Code

After every major feature or architectural change:
- Update the relevant doc in `/docs/`
- Update `BRAIN.md` if a core concept changed
- Add a new ADR in `docs/decisions/` if a significant architecture decision was made
- Update `CHANGELOG.md` with the version/date/feature

Documentation is not an afterthought. It is part of the implementation.
