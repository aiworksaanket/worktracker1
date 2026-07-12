# START_HERE.md

> Welcome to Work Tracker. This guide gets you productive in under an hour.

---

## What Is Work Tracker?

An internal campaign operations platform for Toyota Canada's digital advertising team. It replaces spreadsheets for tracking ad execution across regions, tactics, nameplates, and languages — and adds timeline reporting, dashboard analytics, and budget pacing.

---

## Quick Start (5 minutes)

```bash
npm install
cp .env.example .env.local
# Edit .env.local with your Supabase credentials
npm run dev
# Open http://localhost:3000 → redirects to /dashboard
```

Login requires a user provisioned in Supabase Auth with a matching `profiles` row.

---

## Documentation Reading Order

### For any developer

1. **[brain.md](./brain.md)** — Project overview (10 min)
2. **[business-rules.md](./business-rules.md)** — Rules you must not break (15 min)
3. **[architecture.md](./architecture.md)** — How the system is built (10 min)

### For AI engineers (Devin)

Also read (at repository root):
4. **[../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md)** — Current save state
5. **[../PROJECT_RULES.md](../PROJECT_RULES.md)** — Engineering rules
6. **[../AI_HANDOFF.md](../AI_HANDOFF.md)** — Full onboarding guide

### Before touching a specific module

| Module | Read |
|---|---|
| Campaign Builder | [campaign-builder.md](./campaign-builder.md) + [flows/campaign-builder-flow.md](./flows/campaign-builder-flow.md) |
| Tracker | [tracker.md](./tracker.md) + [flows/tracker-flow.md](./flows/tracker-flow.md) |
| Timeline | [timeline.md](./timeline.md) + [flows/timeline-flow.md](./flows/timeline-flow.md) |
| Pacing | [pacing.md](./pacing.md) + [flows/pacing-sync-flow.md](./flows/pacing-sync-flow.md) |
| Dashboard | [modules/dashboard.md](./modules/dashboard.md) + [flows/dashboard-flow.md](./flows/dashboard-flow.md) |
| Database | [database.md](./database.md) |
| Deployment | [deployment.md](./deployment.md) |

---

## Key Files in the Codebase

| File | What it does |
|---|---|
| `lib/auth.ts` | `requireAdmin()`, `requireUser()`, `getSessionProfile()` |
| `lib/variants.ts` | Social variant constants |
| `lib/campaign-templates.ts` | Tactic ordering + fallback templates |
| `lib/templates.ts` | DB-first template resolver |
| `lib/dashboard-stats.ts` | Dashboard aggregation (pure functions) |
| `lib/timeline.ts` | Timeline report model + grouping |
| `lib/pacing/calculate.ts` | Pacing math |
| `lib/pacing/status.ts` | Pacing thresholds + colors |
| `supabase/schema.sql` | Canonical database schema |
| `types/database.ts` | TypeScript domain types |
| `components/app-sidebar.tsx` | Navigation (current order: Dashboard, Pacing, Tracker, Timeline, Builder) |

---

## Critical Business Rules (memorize these)

1. **Progress = live / total** — approval_pending is NOT done
2. **Timeline is read-only** — never mutates DB
3. **History is trigger-only** — never write `campaign_tracker_history` from app code
4. **Pacing uses weighted rollups** — never average campaign percentages
5. **Server actions always re-verify auth** — `requireAdmin()` first
6. **Schema is manually applied** — append to `schema.sql`, run in Supabase SQL Editor

---

## Documentation Map

```
docs/
├── START_HERE.md          ← You are here
├── brain.md               Project brain
├── vision.md              Why we built this
├── architecture.md        System design
├── database.md            Tables + relationships
├── business-rules.md      All business rules
├── deployment.md          Env vars + production
├── security.md            Security policies
├── coding-guidelines.md   Code conventions
├── glossary.md            Domain terms
├── modules/               Per-module docs
├── flows/                 Data flow diagrams
├── history/               Changelog
├── knowledge/             Tech debt + health reports
└── ai/                    AI handoff docs
```

---

## Quality Checks

```bash
npx tsc --noEmit    # TypeScript — must pass
npm run build       # Production build — must pass
npm run lint        # ESLint — has known errors (see PROJECT_STATUS.md)
```

---

## Need Help?

- **Architecture questions** → [architecture.md](./architecture.md)
- **"Why does X work this way?"** → [business-rules.md](./business-rules.md)
- **"What's the status of Y?"** → [../PROJECT_STATUS.md](../PROJECT_STATUS.md)
- **"What should I build next?"** → [future-roadmap.md](./future-roadmap.md)
- **Domain terms** → [glossary.md](./glossary.md)
