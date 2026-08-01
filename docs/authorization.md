# Authorization

## Product decision (read this first)

WorkTracker360 is an **internal trusted-team** tool.

**All authenticated users are allowed to do operational work** (tracker updates, pacing sync, day-to-day usage).

That is intentional. Do not treat it as a bug.

The `admin` / `team` role still exists for **some** admin-only surfaces (template editing, deletes, campaign lifecycle status, Sheets connection validation).

---

## Roles

| Role | Typical use |
|---|---|
| `admin` | Campaign Builder generate, campaign types, deletes, campaign Active/Inactive/Archived, pacing connection validate |
| `team` | Tracker status updates; can also sync pacing (same as any authenticated user) |

Role is stored in `profiles.role`.  
**Application sessions cannot change `role`** (database trigger + column grants). Change roles in Supabase SQL Editor / service role.

---

## How checks work

```ts
// lib/auth.ts
await requireUser();   // any signed-in profile
await requireAdmin();  // profile.role === 'admin'
```

Every sensitive Server Action calls one of these **again**, even if the UI already hid the button.

---

## What each role can do (current code)

| Action | Gate |
|---|---|
| View dashboard / tracker / timeline / pacing | Authenticated |
| Update tracker statuses / go-live dates | `requireUser()` |
| Sync pacing from Sheets | `requireUser()` |
| Validate Sheets connection | `requireAdmin()` |
| Create/rename/delete campaign types, save templates | `requireAdmin()` |
| Create campaign, generate structures, nameplate admin | `requireAdmin()` |
| Change campaign Active/Inactive/Archived | `requireAdmin()` |
| Delete campaign / nameplate | `requireAdmin()` |

---

## RLS

Postgres RLS is enabled on many tables. Policies vary:

- Some tables allow broad authenticated read/write (operational tables)
- Some admin policies use `profiles.role = 'admin'`
- App-layer `requireAdmin()` remains important

Do not assume RLS alone encodes the full product policy.

---

## See also

- [authentication.md](./authentication.md)
- [security.md](./security.md)
- [BRAIN.md](./BRAIN.md)
