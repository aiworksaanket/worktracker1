# WorkTracker360 Documentation

Internal documentation for developers, operators, and AI assistants.

**Source of truth:** [BRAIN.md](./BRAIN.md)

---

## Start here

| Audience | Read first |
|---|---|
| New developer | [getting-started.md](./getting-started.md) → [developer-guide.md](./developer-guide.md) |
| AI assistant | [BRAIN.md](./BRAIN.md) → [business-rules.md](./business-rules.md) |
| Non-technical user | [plain-english/README.txt](./plain-english/README.txt) · [user-guide.md](./user-guide.md) |
| Security review | [security.md](./security.md) |

---

## Core docs

| Doc | What it covers |
|---|---|
| [getting-started.md](./getting-started.md) | Install, run, first login |
| [installation.md](./installation.md) | Environment setup details |
| [architecture.md](./architecture.md) | System design + diagrams |
| [project-structure.md](./project-structure.md) | Folders and responsibilities |
| [database.md](./database.md) | Tables, constraints, triggers |
| [supabase.md](./supabase.md) | How we use Supabase |
| [authentication.md](./authentication.md) | Login and sessions |
| [authorization.md](./authorization.md) | Roles and Server Action gates |
| [server-actions.md](./server-actions.md) | Mutation entry points |
| [validation.md](./validation.md) | Input validation |
| [security.md](./security.md) | Threat model and hardening |
| [developer-guide.md](./developer-guide.md) | End-to-end engineering guide |
| [coding-standards.md](./coding-standards.md) | Conventions |
| [contributing.md](./contributing.md) | How to contribute |
| [deployment.md](./deployment.md) | Production deploy |
| [release-process.md](./release-process.md) | Merge, tag, rollback |
| [troubleshooting.md](./troubleshooting.md) | Common failures |
| [faq.md](./faq.md) | Short answers |
| [changelog.md](./changelog.md) | History |

---

## Product modules

| Doc | Module |
|---|---|
| [user-guide.md](./user-guide.md) | How to use the app (simple English) |
| [campaign-builder.md](./campaign-builder.md) | Templates + generate |
| [tracker.md](./tracker.md) | Status Kanban |
| [timeline.md](./timeline.md) | Client report generator |
| [campaign-status.md](./campaign-status.md) | Client status spreadsheet + Excel |
| [pacing.md](./pacing.md) | Sheets sync + KPIs |
| [dashboard.md](./dashboard.md) | Progress dashboard |
| [settings.md](./settings.md) | Admin Settings (Show Pacing) |
| [business-rules.md](./business-rules.md) | Rules you must not break |
| [glossary.md](./glossary.md) | Domain terms |

---

## Supporting / archive

| Path | Notes |
|---|---|
| [flows/](./flows/) | Older flow diagrams (may lag — prefer architecture + module docs) |
| [decisions/](./decisions/) | Architecture Decision Records |
| [knowledge/](./knowledge/) | Audit notes, logging, validation history |
| [ai/](./ai/) | Historical handoff reports |

If an archive doc conflicts with BRAIN.md, trust BRAIN.md.
