# Work Tracker

Internal campaign operations platform for Toyota Canada's digital advertising team.

**Replaces spreadsheets** for tracking ad execution, generating client status reports, monitoring KPIs, and syncing budget pacing from Google Sheets.

---

## Quick Start

```bash
npm install
cp .env.example .env.local
# Fill in Supabase credentials (required)
npm run dev
# → http://localhost:3000 (redirects to /dashboard)
```

---

## For AI Engineers (Devin AI Handoff)

**Start here:**

1. [AI_HANDOFF.md](./AI_HANDOFF.md) — onboarding guide
2. [docs/START_HERE.md](./docs/START_HERE.md) — documentation map
3. [PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md) — current save state
4. [PROJECT_RULES.md](./PROJECT_RULES.md) — engineering rules (mandatory)
5. [docs/brain.md](./docs/brain.md) — project brain

**Handoff report:** [docs/ai/engineering-handoff-report.md](./docs/ai/engineering-handoff-report.md)

---

## For Developers

| Doc | Purpose |
|---|---|
| [docs/START_HERE.md](./docs/START_HERE.md) | Getting started |
| [docs/architecture.md](./docs/architecture.md) | System design |
| [docs/business-rules.md](./docs/business-rules.md) | Business rules (do not break) |
| [docs/deployment.md](./docs/deployment.md) | Production setup |
| [docs/glossary.md](./docs/glossary.md) | Domain terminology |

---

## Tech Stack

Next.js 16 · React 19 · TypeScript 5 · Tailwind 4 · Supabase · Google Sheets API

---

## Modules

| Module | Route | Status |
|---|---|---|
| Dashboard | `/dashboard` | ✅ |
| Campaign Pacing | `/pacing/ittt-july` | ✅ Phase 1 |
| Tracker | `/tracker` | ✅ |
| Campaign Timeline | `/timeline` | ✅ |
| Campaign Builder | `/campaign-builder` | ✅ |

---

## Quality Gates

```bash
npx tsc --noEmit    # ✅ Passes
npm run build       # ✅ Passes
npm run lint        # ⚠️ 7 known errors (non-blocking)
```

---

## Environment Variables

See [.env.example](./.env.example). Required: Supabase URL + anon key. Optional: Google Sheets credentials for pacing.

---

## License

Private — internal Toyota Canada tool.
