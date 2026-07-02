# WorkTracker – Project Documentation

> **Read [`BRAIN.md`](./BRAIN.md) first.** It is the permanent knowledge base for this project and should be read before making any code change.

---

## What is this?

WorkTracker is an internal campaign operations platform for managing Toyota Canada digital advertising campaigns. It replaces spreadsheet-based workflows with a structured, database-driven system that covers the full campaign lifecycle:

1. **Campaign Template Configuration** — define which regions, tactics, nameplates, and languages apply to a campaign type
2. **Campaign Structure Generation** — one-click generation of the exact set of tracker items from a template
3. **Work Tracker** — team members update ad statuses (Pending → Approval → Live)
4. **Campaign Timeline** — auto-generated in-market status reports from live events
5. **Dashboard** — real-time KPI aggregation across all active campaigns

---

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.2.9 (App Router) |
| UI Library | React 19 |
| Language | TypeScript 5 |
| Styling | Tailwind CSS v4 |
| Database | Supabase (PostgreSQL) |
| Auth | Supabase Auth (SSR) |
| Drag & Drop | @dnd-kit/core + @dnd-kit/sortable |
| State | zustand 5 (minimal; mostly server state) |
| Components | shadcn/ui + @base-ui/react |
| Icons | lucide-react |

---

## Folder Structure

```
worktracker/
│
├── app/                          # Next.js App Router
│   ├── (protected)/              # All authenticated routes
│   │   ├── layout.tsx            # Auth gate + TopNav shell
│   │   ├── page.tsx              # Home: Campaigns list + Libraries
│   │   ├── dashboard/            # Dashboard page
│   │   ├── campaign-builder/     # Campaign Builder hub + per-campaign builder
│   │   ├── campaign-types/       # Campaign Type template manager
│   │   ├── campaigns/            # Campaign detail: Work Tracker + Structure
│   │   └── timeline/             # Timeline generator
│   ├── auth/                     # Auth callback route
│   ├── login/                    # Login page
│   ├── globals.css               # Global Tailwind styles
│   └── layout.tsx                # Root layout
│
├── components/                   # Shared React components
│   ├── campaign-type-builder.tsx # ★ Main builder UI (admin template editor)
│   ├── tracker-workspace.tsx     # ★ Work Tracker UI
│   ├── timeline-workspace.tsx    # ★ Timeline generator UI
│   ├── dashboard-client.tsx      # ★ Dashboard client component
│   ├── structure-builder-v2.tsx  # Structure Builder (per-campaign)
│   ├── dashboard-charts.tsx      # Donut + Line chart components
│   ├── top-nav.tsx               # Navigation bar
│   └── ui/                       # shadcn primitive components
│
├── lib/                          # Server + shared utilities
│   ├── auth.ts                   # Auth DAL (requireAdmin, requireUser)
│   ├── variants.ts               # Variant constants + helpers
│   ├── campaign-templates.ts     # In-code fallback templates + tactic ordering
│   ├── templates.ts              # DB-first template resolver (server-only)
│   ├── dashboard-stats.ts        # Pure aggregation helpers for Dashboard
│   ├── timeline.ts               # Timeline report model + grouping logic
│   ├── timeline-validation.ts    # Timeline validation engine
│   ├── timeline-export.ts        # Timeline export helpers
│   └── supabase/                 # Supabase client factories (server + browser)
│
├── types/
│   └── database.ts               # All domain types + Supabase Database shape
│
├── supabase/
│   └── schema.sql                # Full schema — run manually in Supabase SQL editor
│
└── docs/                         # ← You are here
    ├── BRAIN.md
    ├── ARCHITECTURE.md
    ├── DATABASE.md
    ├── CAMPAIGN_BUILDER.md
    ├── WORK_TRACKER.md
    ├── TIMELINE.md
    ├── DASHBOARD.md
    ├── PROJECT_PRINCIPLES.md
    ├── ROADMAP.md
    ├── CHANGELOG.md
    ├── CONTRIBUTING.md
    └── decisions/
```

---

## Setup

### Prerequisites
- Node.js ≥ 18
- A Supabase project with the schema from `supabase/schema.sql` applied

### Environment Variables

Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

### Run Development Server

```bash
npm install
npm run dev
```

App runs at `http://localhost:3000`.

### Database

The schema is maintained in `supabase/schema.sql`. It is **additive and idempotent** — safe to re-run. Apply manually in the Supabase SQL editor. Never auto-run migrations.

---

## User Roles

| Role | Access |
|---|---|
| `admin` | Full access: create/edit campaign types, generate structures, manage libraries |
| `team` | Work Tracker read/write only; cannot build or configure |

Roles are stored in the `profiles` table. Every server action re-verifies the role server-side via `lib/auth.ts`.

---

## Current Branch

`feature/structure-builder-v2` — ahead of `origin/main`. This branch contains the V2 Campaign Builder with variant support.

---

## Key Documents

| Document | Purpose |
|---|---|
| [`BRAIN.md`](./BRAIN.md) | Project memory — read this before any change |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Full system architecture + data flow |
| [`DATABASE.md`](./DATABASE.md) | Every table, column, and relationship |
| [`CAMPAIGN_BUILDER.md`](./CAMPAIGN_BUILDER.md) | Campaign Builder deep dive |
| [`WORK_TRACKER.md`](./WORK_TRACKER.md) | Work Tracker deep dive |
| [`TIMELINE.md`](./TIMELINE.md) | Timeline generator deep dive |
| [`DASHBOARD.md`](./DASHBOARD.md) | Dashboard deep dive |
| [`PROJECT_PRINCIPLES.md`](./PROJECT_PRINCIPLES.md) | Rules that govern every change |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Development guidelines |
| [`ROADMAP.md`](./ROADMAP.md) | What's done, in progress, and planned |
| [`CHANGELOG.md`](./CHANGELOG.md) | Major milestones and decisions |
| [`decisions/`](./decisions/) | Architectural Decision Records (ADRs) |
