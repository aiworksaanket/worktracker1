# Repository Health Report

Generated during Devin AI handoff preparation. **No files were deleted or modified.**

---

## Summary

| Metric | Value |
|---|---|
| TypeScript source files | ~107 (.ts/.tsx excluding node_modules, .next) |
| Components | 59 |
| lib/ modules | 41 |
| App routes | 20+ |
| Documentation files | 40+ (after handoff) |
| Build status | ✅ Passes |
| TypeScript | ✅ Passes |
| ESLint | ⚠️ 7 errors, 14 warnings |

---

## Potentially Unused Files

Verified by import search. **Recommendations only — do not auto-delete.**

| File | Evidence | Recommendation |
|---|---|---|
| `components/sidebar.tsx` | No imports found | Legacy — `app-sidebar.tsx` is active. Safe to remove with approval. |
| `components/top-nav.tsx` | No imports found | Legacy nav — sidebar replaced it. Safe to remove with approval. |
| `components/structure-builder-v2.tsx` | No imports found (~1100 lines) | Retired — `/campaigns/[id]/builder` redirects to campaign-builder. Safe to remove with approval. |
| `lib/pacing/sample-data.ts` | No imports found | Sample data fallback removed from load-overview. Safe to remove with approval. |

## Duplicate Components

| Pair | Status |
|---|---|
| `sidebar.tsx` vs `app-sidebar.tsx` | `app-sidebar.tsx` is canonical |
| `structure-builder-v2.tsx` vs `campaign-type-builder.tsx` | `campaign-type-builder.tsx` is canonical |

No functional duplication — legacy files are simply unused.

---

## Dead Code (within active files)

| File | Issue |
|---|---|
| `tracker-workspace.tsx` | Unused vars: `LanguageChip`, `campaignName`, `userRole`, `campaignPending`, `campaignProgress`, `progress`, `handleHomeClick` |
| `lib/auth/remember-me.ts` | Unused destructured vars: `_maxAge`, `_expires` |

These are ESLint warnings, not blocking.

---

## Deprecated / Legacy Routes

| Route | Status |
|---|---|
| `/campaigns/[id]/builder` | Redirects to `/campaign-builder/[id]` |
| `/campaigns/[id]/structure` | Legacy structure view — may still render |
| `/campaigns/[id]/tracker` | Legacy tracker view — may still render |
| `/campaigns/[id]/regions/` | Region management — may still render |

Primary flows use `/campaign-builder/[id]` and `/campaigns/[id]`.

---

## Build Artifacts

| Path | Size | Gitignored |
|---|---|---|
| `.next/` | ~1.7 GB | ✅ Yes |
| `node_modules/` | ~800 MB | ✅ Yes |

Not a repo health issue — normal for local development.

---

## Large Files

| File | Approx Lines | Notes |
|---|---|---|
| `components/campaign-type-builder.tsx` | ~1700 | Complex but active — canonical builder UI |
| `components/structure-builder-v2.tsx` | ~1100 | Unused — largest dead file |
| `components/tracker-workspace.tsx` | ~900 | Active — tracker UI |
| `lib/timeline.ts` | ~750 | Active — timeline logic |
| `supabase/schema.sql` | ~1100 | Active — canonical schema |

No abnormally large files in active code paths.

---

## Performance Observations

| Area | Observation | Severity |
|---|---|---|
| Dashboard page load | 3-round parallel fetch — efficient | Good |
| Pacing overview | Single view query + rollups — efficient | Good |
| Campaign builder page | Multiple parallel queries — acceptable | Good |
| Tracker page | Fetches all items for campaign — may be slow for very large campaigns | Low |
| Timeline generation | Reads full history for scope — may be slow for long date ranges | Low |
| Client bundle | No obvious bloat; zustand unused | Low |

---

## Package Health

| Package | Status |
|---|---|
| `zustand` | Listed but never imported — unused dependency |
| `tsx` | Used in script but not in devDependencies |
| All others | Actively used |

See [dependency-report.md](./dependency-report.md).

---

## Documentation Health

| Check | Status |
|---|---|
| Entry point exists | ✅ `docs/START_HERE.md`, `AI_HANDOFF.md` |
| Business rules documented | ✅ `docs/business-rules.md` |
| Architecture diagrams | ✅ Mermaid in `docs/flows/` |
| Module docs | ✅ `docs/modules/` + individual module files |
| Env vars documented | ✅ `.env.example` |
| Duplicate docs | ⚠️ Uppercase + lowercase coexist |
| Root README updated | ✅ Updated in handoff |

---

## Recommendations (Priority Order)

1. **Do nothing destructive** — all recommendations are optional
2. Add `tsx` to devDependencies
3. Fix 7 ESLint errors when touching builder components
4. Remove 4 unused files with explicit approval
5. Consolidate uppercase/lowercase docs
6. Add test framework for `lib/` pure functions
7. Remove `zustand` from package.json if confirmed unused
