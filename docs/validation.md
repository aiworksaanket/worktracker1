# Validation

## Principle

**Server-side validation is the source of truth.**  
Client checks are for faster UX only.

Never trust browser input.

---

## Shared libraries

| File | Contents |
|---|---|
| `lib/validation/primitives.ts` | trim, UUID, UUID lists, dates, date ranges, booleans, integers |
| `lib/validation/domain.ts` | campaign/tracker statuses, names, language codes, regions, pacing slugs, generate nodes |

These pure helpers are safe to reuse on the client for UX, but Server Actions must call them again.

---

## What is validated today

| Surface | Checks |
|---|---|
| Create campaign | name, type, dates/range, copy-from UUID |
| Generate structures | region, tactic UUID, language/nameplate UUIDs, variant length |
| Campaign types / templates | names, UUIDs, sort order, region parents |
| Tracker status save | status enum, item UUIDs, ownership, archived guard |
| Go-live date | YYYY-MM-DD, live-only items |
| Campaign status | `active` \| `locked` \| `archived` |
| Timeline filters | type/UUID/dates/range |
| Pacing | view slug format |

---

## Database constraints (extra safety)

| Constraint | Purpose |
|---|---|
| `campaign_tracker_items_status_check` | status ∈ pending / approval_pending / live |
| Unique names/codes | campaigns, languages, nameplates, types |
| Profile role trigger | blocks role changes from app sessions |

---

## Error messages

Validation failures return specific user-facing strings (e.g. “Name is required.”).  
Database failures are mapped via `toUserFacingDbError` — no raw Postgres text in the UI.

---

## Adding validation for a new write

1. Add a helper in `lib/validation/` if reusable.
2. Call it at the top of the Server Action.
3. Reject early with `{ ok: false, error }`.
4. Keep client checks optional and non-authoritative.
