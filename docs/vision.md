# Vision

## The Problem

Toyota Canada runs large digital advertising campaigns with many dimensions:

- **Regions** — CEN (OTDA, SWOTDA, NOTDA), PAC (VTDA, BCITDA), PRA (AB, MB, SK), ATL, QUB
- **Tactics** — Display, Demand Gen, YouTube, Social, 3P Tags
- **Nameplates** — vehicle models (Tacoma, Corolla, RAV4, …)
- **Languages** — English, French, Mandarin, Hindi, Punjabi, and more
- **Variants** — Social has Regular, Animated, Video, Carousel creative types

Without a system, tracking which ads are live vs pending is done in spreadsheets. This is error-prone, slow, and makes it hard to generate client-facing status reports or monitor budget pacing.

---

## The Solution

Work Tracker is a structured, database-driven platform that covers the full campaign operations lifecycle:

```mermaid
flowchart LR
    A[Configure Template] --> B[Generate Structure]
    B --> C[Track Execution]
    C --> D[Generate Timeline]
    C --> E[Dashboard KPIs]
    F[Google Sheets] --> G[Monitor Pacing]
```

### What each module solves

| Module | Problem solved |
|---|---|
| **Campaign Builder** | "What should this campaign contain?" — defines regions, tactics, nameplates, languages |
| **Work Tracker** | "Which ads are live?" — team updates status via drag-and-drop Kanban |
| **Campaign Timeline** | "What do we tell the client?" — auto-generated in-market status reports |
| **Dashboard** | "How are we doing overall?" — real-time completion KPIs across campaigns |
| **Campaign Pacing** | "Are we on budget?" — syncs spend data from Google Sheets, calculates pacing % |

---

## Target Users

| Role | Who | What they do |
|---|---|---|
| `admin` | Campaign managers, leads | Configure templates, generate structures, sync pacing, generate timelines |
| `team` | Execution team members | Update tracker statuses (Pending → Live) |

All users are Toyota Canada employees. There is no public-facing component.

---

## Design Philosophy

### Replace spreadsheets, not add another one
Every module exists because a specific spreadsheet workflow was error-prone. The platform should be **easier to scan and compare** than the spreadsheets it replaces.

### Server-first, minimal client state
Business data lives in Supabase. The server fetches it; the client handles interaction only. This keeps the system predictable and auditable.

### Business rules are sacred
Progress formulas, timeline formatting, pacing thresholds, and status transitions encode real operational requirements. They are documented in [business-rules.md](./business-rules.md) and must not change without approval.

### Additive evolution
New features extend the system — new columns, new tables, new views. Existing campaigns and data must continue working.

---

## Long-Term Vision

1. **Full campaign lifecycle automation** — template → structure → tracker → timeline → pacing → dashboard, all connected
2. **Multi-campaign-type support** — P&S, ITTT, Newcomer, and future types each with pacing views
3. **Scheduled sync and alerts** — pacing data refreshes automatically; team notified when regions fall behind
4. **Ad platform integrations** — pull spend and impressions directly from Google Ads, Meta, etc.
5. **Mobile-responsive operations** — team can update tracker from any device

---

## What Work Tracker Is NOT

- Not a media buying platform (no bid management)
- Not a creative asset manager (no file storage)
- Not a client-facing portal (internal tool only)
- Not a generic project management tool (domain-specific to Toyota Canada ad operations)

---

## Success Criteria

A new engineer or AI can:
1. Clone the repo and run it locally in 10 minutes
2. Understand every module by reading `/docs/` in under an hour
3. Make changes confidently without breaking business rules
4. Continue development without prior conversation history

This vision document describes **why** Work Tracker exists. For **how** it works, see [brain.md](./brain.md) and [architecture.md](./architecture.md).
