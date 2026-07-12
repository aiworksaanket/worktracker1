# Work Tracker Documentation

> **New here?** Read [START_HERE.md](./START_HERE.md) first.

---

## Handoff Package (Devin AI)

| Document | Purpose |
|---|---|
| [../AI_HANDOFF.md](../AI_HANDOFF.md) | AI onboarding guide |
| [../PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md) | Project save state |
| [../PROJECT_RULES.md](../PROJECT_RULES.md) | Engineering rules |
| [../PROJECT_STATUS.md](../PROJECT_STATUS.md) | Development status |
| [ai/engineering-handoff-report.md](./ai/engineering-handoff-report.md) | Full handoff report |
| [ai/onboarding.md](./ai/onboarding.md) | Understanding report template |

---

## Core Documentation

| Document | Purpose |
|---|---|
| [START_HERE.md](./START_HERE.md) | Quick start for new engineers |
| [brain.md](./brain.md) | Project brain — main entry point |
| [vision.md](./vision.md) | Why Work Tracker exists |
| [architecture.md](./architecture.md) | System architecture |
| [database.md](./database.md) | Database tables + relationships |
| [business-rules.md](./business-rules.md) | All business rules |
| [deployment.md](./deployment.md) | Env vars + production |
| [security.md](./security.md) | Security policies |
| [coding-guidelines.md](./coding-guidelines.md) | Code conventions |
| [glossary.md](./glossary.md) | Domain terminology |

---

## Module Documentation

| Module | Doc | Flow diagram |
|---|---|---|
| Dashboard | [modules/dashboard.md](./modules/dashboard.md) | [flows/dashboard-flow.md](./flows/dashboard-flow.md) |
| Auth | [modules/auth.md](./modules/auth.md) | — |
| Campaign Builder | [campaign-builder.md](./campaign-builder.md) | [flows/campaign-builder-flow.md](./flows/campaign-builder-flow.md) |
| Tracker | [tracker.md](./tracker.md) | [flows/tracker-flow.md](./flows/tracker-flow.md) |
| Timeline | [timeline.md](./timeline.md) | [flows/timeline-flow.md](./flows/timeline-flow.md) |
| Pacing | [pacing.md](./pacing.md) | [flows/pacing-sync-flow.md](./flows/pacing-sync-flow.md) |

Full index: [modules/README.md](./modules/README.md)

---

## Data Flow Diagrams

| Diagram | File |
|---|---|
| Overall architecture | [flows/overall-architecture.md](./flows/overall-architecture.md) |
| Campaign Builder | [flows/campaign-builder-flow.md](./flows/campaign-builder-flow.md) |
| Tracker | [flows/tracker-flow.md](./flows/tracker-flow.md) |
| Timeline | [flows/timeline-flow.md](./flows/timeline-flow.md) |
| Pacing sync | [flows/pacing-sync-flow.md](./flows/pacing-sync-flow.md) |
| Dashboard | [flows/dashboard-flow.md](./flows/dashboard-flow.md) |

---

## Knowledge Base

| Document | Purpose |
|---|---|
| [knowledge/known-limitations.md](./knowledge/known-limitations.md) | Current limitations |
| [knowledge/technical-debt.md](./knowledge/technical-debt.md) | Technical debt |
| [knowledge/repository-health.md](./knowledge/repository-health.md) | Repo health report |
| [knowledge/dependency-report.md](./knowledge/dependency-report.md) | Dependency analysis |
| [knowledge/security-review.md](./knowledge/security-review.md) | Security audit |

---

## History & Planning

| Document | Purpose |
|---|---|
| [history/changelog.md](./history/changelog.md) | Version history |
| [future-roadmap.md](./future-roadmap.md) | Planned work |
| [decisions/](./decisions/) | Architectural Decision Records |

---

## Legacy Docs (uppercase)

Pre-handoff documentation still valid but superseded by lowercase docs:

`BRAIN.md`, `ARCHITECTURE.md`, `DATABASE.md`, `CAMPAIGN_BUILDER.md`, `WORK_TRACKER.md`, `TIMELINE.md`, `DASHBOARD.md`, `PROJECT_PRINCIPLES.md`, `CONTRIBUTING.md`, `ROADMAP.md`, `CHANGELOG.md`

Prefer lowercase docs for new work.

---

## Maintenance

When adding or changing features, update:
1. Relevant module doc or flow diagram
2. `business-rules.md` if rules change
3. `PROJECT_STATUS.md` if module status changes
4. `history/changelog.md` for releases
5. `database.md` if schema changes
