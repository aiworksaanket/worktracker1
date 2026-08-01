# Project Structure

```
worktracker/
├── app/
│   ├── (protected)/          # Auth-gated app
│   │   ├── dashboard/
│   │   ├── pacing/
│   │   ├── tracker/
│   │   ├── timeline/
│   │   ├── campaign-builder/
│   │   ├── campaign-types/
│   │   ├── campaigns/
│   │   └── **/actions.ts     # Server Actions
│   ├── login/
│   ├── auth/signout/
│   ├── layout.tsx
│   └── globals.css
├── components/               # UI + workspaces
│   ├── pacing/
│   ├── ui/                   # shadcn primitives
│   ├── tracker-workspace.tsx
│   ├── campaign-type-builder.tsx
│   └── ...
├── lib/                      # Business logic
│   ├── auth.ts
│   ├── validation/
│   ├── errors/
│   ├── logging/
│   ├── pacing/
│   ├── pacing-sync/
│   ├── supabase/
│   └── ...
├── supabase/
│   ├── schema.sql            # Canonical schema
│   └── migrations/           # Manual SQL migrations
├── types/database.ts
├── scripts/                  # CLI helpers
├── secrets/                  # Local credentials (gitignored)
├── docs/                     # Documentation (you are here)
├── proxy.ts                  # Next.js 16 session gate
├── next.config.ts            # Headers, CSP, turbopack root
└── package.json
```

---

## Where to put new code

| Kind of change | Put it here |
|---|---|
| New page | `app/(protected)/…` |
| Mutation | `actions.ts` next to the route + validate in `lib/validation` |
| Shared UI | `components/` |
| Pure logic | `lib/` |
| Types | `types/database.ts` (or colocated types if temporary) |
| Schema change | New file in `supabase/migrations/` **and** update `schema.sql` |
| Docs | Update `docs/BRAIN.md` + module doc |

---

## Naming

| Thing | Convention |
|---|---|
| Components | `PascalCase.tsx` |
| Functions | `camelCase` |
| DB columns | `snake_case` |
| Routes | kebab folders |
| Docs | kebab or clear module names under `docs/` |
