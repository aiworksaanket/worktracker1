# Contributing

Guidelines for developers and AI assistants working on WorkTracker.

---

## Before You Start

1. **Read `BRAIN.md` completely.** It is the project memory. Skipping it leads to regressions.
2. **Read the relevant module doc** for the area you are changing (e.g. `CAMPAIGN_BUILDER.md` before touching the builder).
3. **Understand the current state** — check `ROADMAP.md` for what is in progress and what is planned.
4. **Run the dev server** and visually verify the area you are changing before and after.

---

## Development Workflow

### Run the dev server

```bash
npm run dev
```

### After every code change

```bash
npx tsc --noEmit
```

TypeScript must exit clean. Zero errors, zero tolerance.

### Before committing

```bash
npm run build
```

The production build must succeed.

---

## Code Change Rules

### Always analyze before coding

Read the relevant files before writing a single line. Use tools to grep and explore. Never guess at where something is implemented.

### Prefer minimal changes

Change only what needs to change. Do not refactor unrelated code. Do not rename things that work.

### Reuse existing helpers

Before writing a utility function, check `lib/`. Everything in `lib/` is available for reuse:
- Auth checks → `lib/auth.ts`
- Tactic ordering → `lib/campaign-templates.ts`
- Variant logic → `lib/variants.ts`
- Dashboard math → `lib/dashboard-stats.ts`

### Keep server and client separate

- Data fetching belongs in Server Components and Server Actions
- Client Components are for interactivity only
- Never fetch data in a Client Component when a Server Component can do it

### Never duplicate logic

If a calculation exists in `lib/dashboard-stats.ts`, don't re-implement it in a component. Import and reuse.

---

## Database Changes

### Add, never remove

All schema changes must be additive:
- `ALTER TABLE ... ADD COLUMN IF NOT EXISTS ...` with `DEFAULT`
- `CREATE INDEX IF NOT EXISTS ...`
- New tables only — never drop existing ones

### Always add to schema.sql

Every DB change must be appended to `supabase/schema.sql` as idempotent SQL, even if it was applied directly in Supabase first.

### Apply manually

Paste the new SQL block into the Supabase SQL editor. Never auto-migrate.

### Update types/database.ts

After any schema change, update `types/database.ts` to match — both the domain type and the Database map shape (Insert/Update shapes).

---

## Server Actions

```typescript
// Required pattern for every server action
"use server";

import { requireAdmin } from "@/lib/auth"; // or requireUser

export async function myAction(input: MyInput): Promise<MyResult> {
  await requireAdmin();                    // ALWAYS first
  const supabase = await createClient();  // Server-side Supabase client
  // ...mutations...
  revalidatePath("/affected-route");       // Invalidate Next.js cache
  return { ok: true };
}
```

### Never trust client-sent role data

The role must be re-read from the database via `getSessionProfile()` inside `requireAdmin()`. Never accept `role` as a parameter from the client.

---

## Component Guidelines

### Don't redesign without approval

The visual layout is intentional. Don't change padding, sizing, card arrangement, or color scheme without a design reference from the user.

### Keep components focused

Large components should be split when they exceed one clear responsibility. `CampaignTypeBuilder` is intentionally large because it manages one complex workflow — but it should not grow further without good reason.

### Client components: minimal state

Prefer `useMemo` over `useState` for derived data. Prefer props over context. Prefer server data over client fetches.

### Icons

Use `lucide-react` icons only. Do not add icon libraries.

### Styling

Use Tailwind CSS v4 utility classes. Use `cn()` from `lib/utils.ts` for conditional class merging. Do not add CSS files or inline styles.

---

## Adding New Campaign Types

New campaign types should be configured entirely in the database:

1. Insert a row into `campaign_types`
2. Insert rows into `campaign_type_regions` (with sort_order and optional parent)
3. Insert rows into `campaign_type_region_languages`
4. Insert rows into `campaign_type_region_tactic_nameplates`

No code changes are required for new campaign types. Do not add new in-code templates to `lib/campaign-templates.ts`.

---

## Adding New Tactics

New tactics should be:

1. Inserted into the `tactics` table with `active = true`
2. If the tactic needs special UI handling (like Social), update `lib/variants.ts`
3. If the tactic needs a different status flow, document and implement carefully

Most tactics simply work with the existing flow: pending → live.

---

## Documentation Updates

After any major change:

| What changed | What to update |
|---|---|
| New feature | Relevant module doc + `CHANGELOG.md` |
| Architecture change | `BRAIN.md` + `ARCHITECTURE.md` + new ADR in `decisions/` |
| Schema change | `DATABASE.md` + `CHANGELOG.md` |
| Business logic change | Relevant module doc + `PROJECT_PRINCIPLES.md` if needed |
| New route | `ARCHITECTURE.md` routing section |

---

## Commit Messages

Use a consistent format:

```
feat: Add variant sub-tabs for Social tactic in CampaignTypeBuilder
fix: Correct region parent rollup in Dashboard data fetch
docs: Update BRAIN.md with variant architecture overview
chore: Run additive SQL for variant columns (manual Supabase apply)
```

Prefix: `feat`, `fix`, `docs`, `chore`, `refactor`, `style`

---

## AI Assistant Specific Rules

1. Run `code_search` before editing — don't guess file locations
2. Read files with `read_file` before editing them — never edit from memory
3. Use `multi_edit` for multiple changes to the same file
4. Always run `npx tsc --noEmit` after changes and report the result
5. Never auto-run destructive commands (DELETE, DROP, rm -rf)
6. If asked to "fix" the dashboard, read the current code first — previous sessions have shown the file is often already correct
7. Schema changes: always append to `schema.sql` AND note in the response that manual SQL execution is needed
8. When the user says "push to git", show the git commands for approval — never auto-push
