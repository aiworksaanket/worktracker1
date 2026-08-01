# AI_HANDOFF.md — Devin AI Onboarding Guide

> **Superseded for day-to-day work.** Start with [`docs/BRAIN.md`](docs/BRAIN.md), then [`docs/developer-guide.md`](docs/developer-guide.md).  
> This file remains as a historical Devin onboarding checklist and may lag the current implementation.

---


## Objective

Become productive on Work Tracker **without prior chat history**. Read the documentation, verify against the codebase, produce a understanding report, then begin development.

**This handoff task did NOT change any application code, business logic, UI, or database schema.**

---

## Step 1 — Read Documentation (in order)

| # | Document | Purpose | Time |
|---|---|---|---|
| 1 | [README.md](README.md) | Repository overview | 2 min |
| 2 | [docs/START_HERE.md](docs/START_HERE.md) | Documentation map | 3 min |
| 3 | [docs/brain.md](docs/brain.md) | Project brain — vision, modules, data flow | 10 min |
| 4 | [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | Current save state | 5 min |
| 5 | [PROJECT_RULES.md](PROJECT_RULES.md) | Engineering rules — MUST follow | 10 min |
| 6 | [PROJECT_STATUS.md](PROJECT_STATUS.md) | What's done, in progress, planned | 5 min |
| 7 | [docs/architecture.md](docs/architecture.md) | System architecture + diagrams | 10 min |
| 8 | [docs/business-rules.md](docs/business-rules.md) | All business rules | 15 min |
| 9 | [docs/database.md](docs/database.md) | Database tables and relationships | 10 min |

**Total: ~70 minutes of reading before writing code.**

---

## Step 2 — Read Module Docs (as needed)

| Module | Document |
|---|---|
| Campaign Builder | [docs/campaign-builder.md](docs/campaign-builder.md) |
| Work Tracker | [docs/tracker.md](docs/tracker.md) |
| Timeline | [docs/timeline.md](docs/timeline.md) |
| Pacing | [docs/pacing.md](docs/pacing.md) |
| Dashboard | [docs/modules/dashboard.md](docs/modules/dashboard.md) |
| Auth | [docs/modules/auth.md](docs/modules/auth.md) |

---

## Step 3 — Read Flow Diagrams

| Flow | Document |
|---|---|
| Overall architecture | [docs/flows/overall-architecture.md](docs/flows/overall-architecture.md) |
| Campaign Builder | [docs/flows/campaign-builder-flow.md](docs/flows/campaign-builder-flow.md) |
| Tracker | [docs/flows/tracker-flow.md](docs/flows/tracker-flow.md) |
| Timeline | [docs/flows/timeline-flow.md](docs/flows/timeline-flow.md) |
| Pacing sync | [docs/flows/pacing-sync-flow.md](docs/flows/pacing-sync-flow.md) |
| Dashboard | [docs/flows/dashboard-flow.md](docs/flows/dashboard-flow.md) |

---

## Step 4 — Scan the Codebase

Verify documentation against implementation. Key files:

| Area | Files to read |
|---|---|
| Auth | `lib/auth.ts`, `proxy.ts`, `app/(protected)/layout.tsx` |
| Builder | `components/campaign-type-builder.tsx`, `app/(protected)/campaigns/actions.ts` |
| Tracker | `components/tracker-workspace.tsx`, `lib/tracker.ts` |
| Timeline | `lib/timeline.ts`, `app/(protected)/timeline/actions.ts` |
| Dashboard | `lib/dashboard-stats.ts`, `components/dashboard-client.tsx` |
| Pacing | `lib/pacing/calculate.ts`, `lib/pacing-sync/run-sync.ts` |
| Schema | `supabase/schema.sql`, `types/database.ts` |
| Sidebar | `components/app-sidebar.tsx` |

---

## Step 5 — Environment Setup

```bash
git clone <repo-url>
cd worktracker
npm install
cp .env.example .env.local
# Fill in Supabase credentials
# Optionally: Google Sheets credentials for pacing
npm run dev
```

See [docs/deployment.md](docs/deployment.md) for full setup.

---

## Step 6 — Verify Quality Gates

```bash
npx tsc --noEmit    # Must pass
npm run build       # Must pass
npm run lint        # Has known errors (7) — see PROJECT_STATUS.md
```

---

## Step 7 — Produce Understanding Report

Before making any changes, produce a report covering:

1. **Project summary** — what Work Tracker does and for whom
2. **Architecture** — Next.js + Supabase + Google Sheets
3. **Module status** — what's complete vs planned
4. **Business rules** — critical invariants you must preserve
5. **Data flow** — how data moves through the system
6. **Current priorities** — recommended next work
7. **Known limitations** — what NOT to assume works
8. **Technical debt** — what needs cleanup
9. **Security posture** — secrets handling
10. **Questions** — anything unclear after reading docs + code

Template: [docs/ai/onboarding.md](docs/ai/onboarding.md)

---

## Critical Rules for AI Engineers

### DO
- Read docs before coding
- Follow [PROJECT_RULES.md](PROJECT_RULES.md)
- Keep business logic in `lib/`
- Call `requireAdmin()` / `requireUser()` in every server action
- Update documentation when changing features
- Run `npx tsc --noEmit` after changes

### DO NOT
- Change business logic without approval
- Redesign UI without approval
- Write to `campaign_tracker_history` from app code
- Add mutations to timeline actions
- Average pacing percentages (use weighted rollups)
- Commit secrets or credentials
- Auto-delete files or refactor unrelated modules
- Drop database columns or tables

---

## Knowledge Base Structure

```
docs/
├── README.md              Documentation index
├── START_HERE.md          Quick start for new engineers
├── brain.md               Project brain (main entry)
├── vision.md              Why Work Tracker exists
├── architecture.md        System architecture
├── database.md            Database reference
├── business-rules.md      All business rules
├── deployment.md          Env vars + production
├── security.md            Security policies
├── coding-guidelines.md   Code conventions
├── glossary.md            Domain terminology
├── modules/               Per-module deep dives
├── flows/                 Mermaid data flow diagrams
├── history/               Changelog
├── knowledge/             Tech debt, health reports
└── ai/                    AI-specific handoff docs
```

---

## Support Files at Repository Root

| File | Purpose |
|---|---|
| `PROJECT_CONTEXT.md` | Save state snapshot |
| `PROJECT_RULES.md` | Engineering rules |
| `PROJECT_STATUS.md` | Development status |
| `AI_HANDOFF.md` | This file |
| `.env.example` | Environment variable template |

---

## Final Engineering Report

The comprehensive handoff report is at:
**[docs/ai/engineering-handoff-report.md](docs/ai/engineering-handoff-report.md)**

It contains project summary, architecture, security review, dependency report, repository health, and Devin AI readiness assessment.

---

## Contact & Context

- **Client:** Toyota Canada digital advertising team
- **Internal tool** — no public access
- **Previous development:** Cursor AI-assisted development through July 2026
- **Handoff target:** Devin AI (Claude Opus) for continued development
