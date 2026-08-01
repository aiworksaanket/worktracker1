# PROJECT_STATUS.md — Development Status

> Last updated: July 2026 (Devin AI handoff). Update this file when module status changes.

---

## Completed Features

### Foundation (V1.0)
- [x] Next.js 16 App Router + Supabase setup
- [x] Supabase Auth with email/password login
- [x] `profiles` table with `admin` / `team` roles
- [x] Protected layout with sidebar navigation
- [x] Proxy session refresh (`proxy.ts`)
- [x] Campaign CRUD
- [x] Global libraries: tactics, languages, nameplates

### Campaign Structures (V1.1)
- [x] `campaign_structures` + join tables
- [x] `generateCampaignStructures()` server action
- [x] Structure reconciliation (upsert + prune obsolete)

### Work Tracker (V1.2)
- [x] Drag-and-drop Kanban UI (`@dnd-kit`)
- [x] Status model: pending, approval_pending, live
- [x] Social approval flow (two-step)
- [x] `campaign_tracker_history` with Postgres trigger
- [x] Per-item history modal
- [x] Progress bar (live/total)
- [x] Go-live date editor

### Campaign Timeline (V1.3)
- [x] `generateTimeline()` read-only server action
- [x] `buildTimelineReport()` with grouping + formatting
- [x] "Fully live by X" / "X onwards" coverage logic
- [x] Eastern Canada timezone
- [x] In-UI editor, validation, copy, export

### Dashboard (V1.4–V1.6)
- [x] Real-time KPI dashboard
- [x] 3×2 equal-card grid layout
- [x] Scope filter by campaign type
- [x] DonutChart + LineChart SVG components
- [x] `lib/dashboard-stats.ts` pure aggregation

### Campaign Type Templates (V1.5)
- [x] DB-first template system
- [x] Campaign Builder hub page
- [x] `CampaignTypeBuilder` dual-mode component
- [x] Quick-create nameplates and languages

### Campaign Builder V2 (V2.0)
- [x] Social variant sub-types (Regular, Animated, Video, Carousel)
- [x] Dynamic tactic enablement
- [x] `variant` column on structures + template nameplates
- [x] Disabled tactic UI hints

### Campaign Pacing (V2.1)
- [x] ITTT July pacing view
- [x] Google Sheets service account integration
- [x] Connection validation (UI + CLI)
- [x] Manual sync with audit log
- [x] Pacing calculations (weighted rollups)
- [x] KPI row + 2×2 tactic card grid
- [x] Horizontal progress bars with light color palette
- [x] YouTube "not live" rule
- [x] Worksheet pattern filtering for ITTT July

### Documentation (V2.1)
- [x] Project Brain knowledge base (`docs/`)
- [x] Devin AI handoff package (this file set)
- [x] Mermaid architecture diagrams
- [x] Security and repository health reports

### Stabilization Sprint 1 (V2.2)
- [x] RLS hardening: admin-only write policies on all core tables
- [x] Removed unnecessary `campaign_tracker_history` INSERT policy (trigger-only)
- [x] Corrected `PROJECT_PRINCIPLES.md` to reflect reconciliation generation model
- [x] Generate/Update dialog: accurate data-loss warning + destructive button style
- [x] Schema hardening SQL appended to `supabase/schema.sql` (idempotent)

---

## Features In Progress

| Feature | Status | Notes |
|---|---|---|
| Git merge to main | Pending | Branch has uncommitted pacing + docs changes |
| Schema apply (pacing tables) | May be done | Verify in production Supabase |

---

## Planned Features

### Short-term
- Newcomer pacing view
- Dashboard pacing integration
- Scheduled pacing sync (cron)
- Campaign copy flow
- Locked campaign enforcement

### Medium-term
- Pacing alerts (email/Slack)
- Mobile-responsive Tracker
- Multi-language Timeline (French)
- Remove in-code template fallback

### Long-term
- Ad platform API integrations
- AI anomaly detection for pacing
- Multi-tenant support

See [docs/future-roadmap.md](docs/future-roadmap.md).

---

## Current Bugs

No tracked production bugs at handoff. Known code quality issues:

| Issue | Severity | File(s) |
|---|---|---|
| ESLint `set-state-in-effect` errors (7) | Low | `campaign-type-builder.tsx`, `structure-builder-v2.tsx`, others |
| Unused variables warnings (14) | Low | `tracker-workspace.tsx`, `remember-me.ts` |
| `tsx` missing from devDependencies | Low | `package.json` — pacing validate script |

---

## Known Limitations

See [docs/knowledge/known-limitations.md](docs/knowledge/known-limitations.md) and [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

---

## Next Priorities

1. Newcomer pacing view + importer patterns
2. Dashboard pacing widget
3. Scheduled sync automation
4. ESLint error cleanup (non-urgent)
5. Remove unused legacy components (with approval)

---

## Recent Changes

| Date | Change |
|---|---|
| Jul 2026 | Stabilization Sprint 1: RLS hardening, docs corrections, generate dialog warning |
| Jul 2026 | Devin AI handoff documentation package created |
| Jul 2026 | Sidebar nav reordered: Dashboard → Pacing → Tracker → Timeline → Builder |
| Jul 2026 | Pacing UI reverted to horizontal progress bars (light color palette) |
| Jul 2026 | Google Sheets integration validated and live sync enabled |
| Jul 2026 | ITTT July importer: worksheet patterns, region parsing, YouTube not-live |
| Jun 2026 | Campaign Builder V2 variant architecture |
| Jun 2026 | Dashboard V2 3×2 layout |

Full history: [docs/history/changelog.md](docs/history/changelog.md)

---

## Quality Gates

| Gate | Status |
|---|---|
| `npm run build` | ✅ Pass |
| `npx tsc --noEmit` | ✅ Pass |
| `npm run lint` | ⚠️ 7 errors (non-blocking) |
| Secrets excluded from git | ✅ Verified |
| Documentation complete | ✅ This handoff package |
