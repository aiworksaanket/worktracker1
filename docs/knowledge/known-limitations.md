# Known Limitations

Current limitations as of the Devin AI handoff (July 2026). Verified against codebase.

---

## Pacing

1. **ITTT July only** — single `pacing_views` row (`slug: ittt-july`). Newcomer and other views not built.
2. **Manual sync** — no cron/scheduled sync. Admin must click Sync or run CLI validation.
3. **Reporting regions ≠ Builder regions** — pacing parses OTDA/VTDA/etc. from sheet campaign names, not from `campaign_type_regions` hierarchy.
4. **No dashboard integration** — pacing KPIs not shown on main dashboard.
5. **Tactic detail page minimal** — route `/pacing/[viewSlug]/[tacticSlug]` exists but has limited content.
6. **Sample data removed** — empty DB shows zero-state, not demo data (`lib/pacing/sample-data.ts` exists but is unused).

## Campaign Operations

7. **Campaign type stored as text** — `campaigns.campaign_type` is not FK to `campaign_types`.
8. **In-code template fallback** — P&S and ITTT fallbacks in `lib/campaign-templates.ts` when DB has no region rows.
9. **Structure pruning deletes data** — removing a structure from builder config cascade-deletes its tracker items.
10. **Campaign copy not implemented** — `copied_from_campaign_id` column exists but no UI.
11. **Locked status not enforced** — `status: "locked"` in schema but UI doesn't prevent edits.

## Infrastructure

12. **Schema manually applied** — no migration runner; drift must be reconciled in `schema.sql`.
13. **Partial RLS** — most tables rely on app-layer `requireAdmin()`, not full DB policies.
14. **No automated test suite** — business logic untested by CI.
15. **`tsx` not in devDependencies** — `npm run pacing:validate` may need `npx tsx`.

## UI/UX

16. **Desktop-optimized** — Tracker drag-and-drop not mobile-responsive.
17. **Legacy routes exist** — `/campaigns/[id]/builder`, `/structure`, `/tracker` redirect or remain as alternate paths.
18. **ESLint errors** — 7 `react-hooks/set-state-in-effect` errors (build passes).

## Integrations

19. **Google Sheets read-only** — no write-back to sheet.
20. **No ad platform APIs** — spend data comes from manual sheet entry, not Google Ads/Meta APIs.
21. **No notifications** — no email/Slack alerts for pacing or tracker events.

---

## What Works Well

- Full campaign lifecycle: template → generate → track → timeline → dashboard
- Pacing sync with validation gate before live sync
- Immutable tracker history for audit trail
- Weighted pacing calculations (mathematically correct)
- Comprehensive documentation package for handoff
