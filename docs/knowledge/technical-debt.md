# Technical Debt

Tracked technical debt as of Devin AI handoff. Do not auto-fix — review and prioritize.

---

## High Priority

| Item | Detail | Impact |
|---|---|---|
| No automated tests | Zero test files in repo | Regression risk on business logic changes |
| Partial RLS | App-layer auth is primary enforcement | Security gap if server action bypassed |
| ESLint errors (7) | `react-hooks/set-state-in-effect` in builder components | Code quality; may indicate render issues |

## Medium Priority

| Item | Detail | Impact |
|---|---|---|
| `campaigns.campaign_type` as text | No FK to `campaign_types` | Orphaned type references possible |
| In-code template fallback | `CAMPAIGN_TEMPLATES` in `lib/campaign-templates.ts` | Duplication with DB; maintenance burden |
| Structure pruning | Generation deletes obsolete structures + tracker items | Data loss if builder misconfigured |
| `tsx` missing from devDependencies | Pacing validate script depends on npx | Dev experience friction |
| Duplicate documentation | Uppercase + lowercase docs in `/docs/` | Confusion about canonical source |

## Low Priority

| Item | Detail | Impact |
|---|---|---|
| Unused component: `sidebar.tsx` | Not imported anywhere; `app-sidebar.tsx` is active | Dead code |
| Unused component: `top-nav.tsx` | Not imported anywhere | Dead code |
| Unused component: `structure-builder-v2.tsx` | Not imported; legacy builder retired | ~1100 lines dead code |
| Unused file: `lib/pacing/sample-data.ts` | No imports found | Dead code |
| Unused dependency: `zustand` | In package.json, never imported | Bundle size (minimal) |
| Legacy routes | `/campaigns/[id]/builder` redirects; others may linger | Navigation confusion |
| `.next/` build artifacts | 1.7GB locally (gitignored) | Disk space locally only |
| `node_modules/` | 800MB (gitignored) | Normal |

---

## Architectural Debt

| Item | Current | Ideal |
|---|---|---|
| State management | Server-first (good) | Continue this pattern |
| Pacing ↔ Dashboard | Separate data sources | Unified operations view |
| Pacing ↔ Tracker | No connection | Cross-reference pacing with execution status |
| Schema migration | Manual SQL paste | Consider Supabase CLI migrations |
| Campaign type FK | Text match | Proper FK with migration |

---

## Documentation Debt

| Item | Status |
|---|---|
| Uppercase legacy docs (BRAIN.md, etc.) | Coexist with lowercase — consolidate when ready |
| `docs/README.md` | References old structure — updated in handoff |
| Root `README.md` | Was default Next.js template — updated in handoff |

---

## Dependency Debt

See [dependency-report.md](./dependency-report.md) for full analysis.

Key items:
- `zustand` — unused, can remove with approval
- `tsx` — needed but not in devDependencies
- No test framework installed

---

## Recommended Cleanup Order

1. Add `tsx` to devDependencies
2. Fix ESLint errors in builder components
3. Consolidate duplicate docs (remove uppercase when ready)
4. Remove unused components with explicit approval
5. Add test framework + tests for `lib/pacing/calculate.ts`, `lib/timeline.ts`, `lib/dashboard-stats.ts`
6. Implement full RLS
7. Remove in-code template fallback after DB confirmation
