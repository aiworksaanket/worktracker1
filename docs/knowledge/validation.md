# Data Integrity & Server Validation

Phase 4 of security hardening. **Server Actions are the source of truth** for write validation. Client checks remain for UX only.

Shared helpers live in:

- `lib/validation/primitives.ts` — trim, UUID, dates, booleans, integers
- `lib/validation/domain.ts` — campaign/tracker statuses, names, language codes, regions, pacing slugs, generate nodes

---

## Validation improvements (this phase)

| Area | Change |
|---|---|
| Campaign create | New `createCampaign` Server Action; form no longer inserts via browser Supabase |
| Structure generate | UUID/region/variant validation on every node; DB errors sanitized |
| Campaign types | Name/UUID/boolean validation; full template payload validated before writes |
| Nameplates / languages | Shared name/code validators; language dialog uses `quickCreateLanguage` |
| Tracker | Status + go-live date saves go through Server Actions; archived campaigns rejected; ownership checked |
| Campaign status | Admin selector uses `updateCampaignStatus` (enum + UUID) |
| Timeline | Filters validated (type/UUID/dates/range) before queries |
| Pacing | View slug validated on overview/detail/sync/status |

---

## Already existed (before Phase 4)

- Admin gating via `requireAdmin()` / `requireUser()` on most Server Actions
- Trim + non-empty checks on campaign type names and nameplate names (inline)
- Unique-violation mapping (`23505`) for duplicate names/codes
- Archived campaign blocked from structure generate
- Client-side date range check on campaign create form
- Unique DB constraints on `campaigns.name`, `languages.code`, `nameplates.name`, `campaign_types.name`

---

## Still missing / deferred

| Gap | Notes |
|---|---|
| Legacy `StructureBuilderForm` client writes | Unused in app routes; still inserts via browser Supabase if revived |
| Dashboard configuration | No separate write surface beyond campaign status / pacing reads |
| FK existence checks for every template language/nameplate ID | Relies on Postgres FK errors today |
| Social-only `approval_pending` transition rules | Not invented here — enum accepted; product rules stay elsewhere |
| Restrict `syncPacingView` to admin | Authz change — out of Phase 4 scope |
| `profiles.role` self-update | RLS issue — later phase |

---

## Recommended future DB constraints (do not apply in this phase)

1. **Tracker status CHECK** (already documented in `supabase/schema.sql`):

   ```sql
   alter table public.campaign_tracker_items
     add constraint campaign_tracker_items_status_check
     check (status in ('pending', 'approval_pending', 'live'));
   ```

2. **Campaign date range CHECK** — `end_date is null or start_date is null or end_date >= start_date`

3. **Language code format CHECK** — align with `requireLanguageCode` (uppercase alnum/`_`/`-`)

4. **Non-empty trimmed names** — `check (length(trim(name)) > 0)` on campaigns / nameplates / campaign_types

5. **Pacing view slug format** — `check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$')`

Only add these after confirming no legacy rows would fail the constraint.
