# Validation notes (security hardening)

Canonical living doc: **[../validation.md](../validation.md)**

## Applied in production

- Shared helpers: `lib/validation/primitives.ts`, `lib/validation/domain.ts`
- Major writes validated in Server Actions
- Tracker / campaign create / status / languages use Server Actions
- DB: `campaign_tracker_items_status_check`
- DB: `profiles.role` lock trigger (`20260726091500_lock_profile_role.sql`)

## Still open / future

- Legacy unused `StructureBuilderForm` client writes if revived
- History not fully append-only (cascade deletes still need DELETE paths)
- Optional extra CHECKs (date range, language code format) — not required for current release
