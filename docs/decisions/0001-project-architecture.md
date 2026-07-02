# ADR 0001 – Project Architecture

**Date**: 2026  
**Status**: Accepted

---

## Context

Toyota Canada's digital advertising team was managing campaign tracking in spreadsheets. As campaigns grew in complexity (5+ tactics, 10+ regions, 100+ nameplates, multiple languages), the manual process became error-prone and slow.

A purpose-built internal platform was needed.

---

## Decision

Build a Next.js 16 (App Router) + Supabase application with:

- **Server-first architecture**: Data fetching in Server Components, mutations via Server Actions
- **Supabase for auth + database**: PostgreSQL with Supabase Auth for user management
- **Two user roles**: `admin` (full access) and `team` (tracker updates only)
- **Template-driven generation**: Campaign structures are generated from templates, not built manually
- **Append-only history**: Status changes are logged to an immutable table via Postgres trigger

---

## Alternatives Considered

| Alternative | Reason Not Chosen |
|---|---|
| SPA (React + REST API) | Server Components give better initial load and simpler data fetching |
| Full spreadsheet replacement (Airtable/Notion) | No custom workflow, no generation, no timeline automation |
| Custom CMS | Too heavyweight for this specific workflow |
| Firebase | PostgreSQL relational model better fits the data relationships |

---

## Consequences

- All pages are server-rendered by default (good for performance, admin security)
- Client Components are minimized (only for interactivity)
- Supabase handles auth, database, and real-time subscriptions (if needed later)
- The two-role model is simple and sufficient for the current team structure
- The template system means campaign setup is fast and consistent

---

## Future Considerations

- Row-Level Security (RLS) at the database layer should be added for production hardening
- Real-time updates (Supabase Realtime) could be added to the tracker if teams need live collaboration
