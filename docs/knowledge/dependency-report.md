# Dependency Report

Generated during Devin AI handoff. Versions from `package.json` and `package-lock.json`.

---

## Runtime Environment

| Tool | Version (handoff environment) |
|---|---|
| Node.js | v22.21.0 |
| npm | (bundled with Node) |

**Recommended:** Node.js ≥ 18 (per project docs)

---

## Core Framework

| Package | Version | Purpose |
|---|---|---|
| `next` | 16.2.9 | App Router framework |
| `react` | 19.2.4 | UI library |
| `react-dom` | 19.2.4 | React DOM renderer |
| `typescript` | ^5 | Type system |

---

## Styling

| Package | Version | Purpose |
|---|---|---|
| `tailwindcss` | ^4 | Utility CSS |
| `@tailwindcss/postcss` | ^4 | PostCSS integration |
| `tw-animate-css` | ^1.4.0 | Animation utilities |
| `class-variance-authority` | ^0.7.1 | Component variants |
| `clsx` | ^2.1.1 | Class name utility |
| `tailwind-merge` | ^3.6.0 | Tailwind class merging |
| `shadcn` | ^4.11.0 | Component system |

---

## Database & Auth

| Package | Version | Purpose |
|---|---|---|
| `@supabase/supabase-js` | ^2.108.2 | Supabase client |
| `@supabase/ssr` | ^0.12.0 | Server-side auth cookies |

---

## Google Integration

| Package | Version | Purpose |
|---|---|---|
| `googleapis` | ^173.0.0 | Google Sheets API |

---

## UI Components & Interaction

| Package | Version | Purpose |
|---|---|---|
| `@base-ui/react` | ^1.6.0 | Headless UI primitives |
| `lucide-react` | ^1.21.0 | Icons |
| `@dnd-kit/core` | ^6.3.1 | Drag-and-drop (Tracker) |
| `@dnd-kit/sortable` | ^10.0.0 | Sortable lists |
| `@dnd-kit/utilities` | ^3.2.2 | DnD utilities |

---

## State Management

| Package | Version | Status |
|---|---|---|
| `zustand` | ^5.0.14 | ⚠️ **Unused** — listed but never imported |

---

## Dev Dependencies

| Package | Version | Purpose |
|---|---|---|
| `eslint` | ^9 | Linting |
| `eslint-config-next` | 16.2.9 | Next.js ESLint rules |
| `@types/node` | ^20 | Node types |
| `@types/react` | ^19 | React types |
| `@types/react-dom` | ^19 | React DOM types |

### Missing from devDependencies

| Package | Needed by | Recommendation |
|---|---|---|
| `tsx` | `npm run pacing:validate` script | Add to devDependencies |

---

## Scripts

| Script | Command | Status |
|---|---|---|
| `dev` | `next dev` | ✅ Works |
| `build` | `next build` | ✅ Passes |
| `start` | `next start` | ✅ Works |
| `lint` | `eslint` | ⚠️ 7 errors |
| `pacing:validate` | `tsx --env-file=.env.local scripts/...` | ⚠️ Needs `tsx` installed |

---

## Upgrade Recommendations

| Package | Current | Recommendation | Risk |
|---|---|---|---|
| `zustand` | ^5.0.14 | **Remove** — unused | None |
| `tsx` | (missing) | **Add** to devDependencies | None |
| `next` | 16.2.9 | Stay on 16.x — read `node_modules/next/dist/docs/` before upgrading | Breaking changes possible |
| `googleapis` | ^173.0.0 | Monitor for security updates | Low |
| `@supabase/supabase-js` | ^2.108.2 | Safe to patch-update within ^2 | Low |
| Test framework | (none) | **Add** vitest or jest for `lib/` tests | None |

### Do NOT upgrade without testing

- **Next.js major versions** — this project uses Next.js 16 with breaking changes from training data. Read `node_modules/next/dist/docs/` and `AGENTS.md` before any upgrade.
- **React major versions** — currently on React 19; verify compatibility before downgrading

---

## Dependency Tree Health

| Check | Result |
|---|---|
| Known vulnerabilities | Not scanned (run `npm audit` separately) |
| Duplicate packages | None observed |
| Peer dependency conflicts | None blocking build |
| Lock file present | ✅ `package-lock.json` |

---

## Bundle Observations

- No heavy charting library — dashboard uses custom SVG components
- No ORM — direct Supabase client queries
- No state management library in use (zustand unused)
- `googleapis` is server-only (pacing sync) — not in client bundle

Overall dependency footprint is lean and appropriate for the application scope.
