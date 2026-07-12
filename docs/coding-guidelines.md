# Coding Guidelines

Conventions used throughout Work Tracker. Follow these when adding or modifying code.

---

## Language & Framework

- **TypeScript** everywhere — no `.js` source files
- **Next.js 16 App Router** — Server Components by default, `"use client"` only when needed
- **React 19** — functional components, hooks for local UI state
- **Tailwind CSS 4** — utility classes, design tokens from `app/globals.css`

---

## File Organization

| Location | Contains |
|---|---|
| `app/(protected)/[module]/page.tsx` | Server Component page loaders |
| `app/(protected)/[module]/actions.ts` | Server Actions (`"use server"`) |
| `components/[name].tsx` | React components |
| `components/ui/` | shadcn primitives only |
| `components/pacing/` | Pacing-specific components |
| `lib/[name].ts` | Business logic, pure helpers |
| `lib/pacing/` | Pacing module logic |
| `lib/pacing-sync/` | Google Sheets integration |
| `lib/supabase/` | Supabase client factories |
| `types/database.ts` | Domain types |

---

## Naming Conventions

| Entity | Convention | Example |
|---|---|---|
| React components | PascalCase | `TrackerWorkspace` |
| Files (components) | kebab-case | `tracker-workspace.tsx` |
| Functions | camelCase | `buildTimelineReport` |
| Constants | SCREAMING_SNAKE or PascalCase export | `PACING_UNDER_MAX`, `CAMPAIGN_TZ` |
| DB columns | snake_case | `campaign_structure_id` |
| Types | PascalCase | `PacingCampaignRow` |
| Server actions | camelCase verb | `generateCampaignStructures` |
| Routes | kebab-case | `/campaign-builder/[campaignId]` |

---

## Server Actions

```typescript
"use server";

import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type ActionResult =
  | { ok: true }
  | { ok: false; error: string };

export async function myAction(input: Input): Promise<ActionResult> {
  try {
    await requireAdmin();           // 1. Auth first
    const supabase = await createClient();  // 2. Client
    // ... business logic
    revalidatePath("/relevant");    // 3. Cache invalidation
    return { ok: true };
  } catch (error) {
    return { ok: false, error: "..." };
  }
}
```

---

## Server Components (Page Loaders)

```typescript
export default async function MyPage() {
  const supabase = await createClient();

  const [a, b, c] = await Promise.all([
    supabase.from("table_a").select(...),
    supabase.from("table_b").select(...),
    supabase.from("table_c").select(...),
  ]);

  return <MyClient data={...} />;
}
```

Always parallelize independent fetches with `Promise.all()`.

---

## Client Components

```typescript
"use client";

// Only for: drag-and-drop, tabs, filters, modals, transitions
// Never store canonical business data here
```

Minimize `useState` — prefer server-fetched props.

---

## Pure Business Logic (`lib/`)

- No React imports
- No Supabase imports (except `lib/templates.ts`, `lib/tracker.ts` which are server DAL)
- Pure functions with typed inputs/outputs
- Examples: `lib/dashboard-stats.ts`, `lib/timeline.ts`, `lib/pacing/calculate.ts`

Mark server-only files:

```typescript
import "server-only";
```

---

## Type Safety

- All domain types in `types/database.ts`
- Use Supabase `Database` type for query results
- Run `npx tsc --noEmit` after every change
- Prefer explicit return types on exported functions

---

## Error Handling

- Server actions: return `{ ok: false, error: string }` — don't throw to client
- Catch `AuthorizationError` from `lib/auth.ts` and convert to user message
- Pacing sync: collect warnings per-row, don't abort entire run
- Google Sheets: structured validation report before sync

---

## Styling

- Use Tailwind utility classes
- Use CSS variables: `bg-card`, `text-foreground`, `border-border`, `text-primary`
- Card pattern: `rounded-lg border border-border bg-card p-4 shadow-sm`
- Percentages: `tabular-nums` class
- Section headers: `text-sm font-bold uppercase tracking-wide`

Do not introduce new color palettes without approval.

---

## Component Reuse

| Need | Use |
|---|---|
| Button | `components/ui/button.tsx` |
| Card | `components/ui/card.tsx` |
| Dialog | `components/ui/dialog.tsx` |
| Select | `components/ui/select.tsx` |
| Confirm action | `components/confirm-dialog.tsx` |
| Class merging | `cn()` from `lib/utils.ts` |

---

## Imports

```typescript
// External packages first
import { useState } from "react";
import Link from "next/link";

// Internal absolute imports (@/ alias)
import { requireAdmin } from "@/lib/auth";
import { TrackerWorkspace } from "@/components/tracker-workspace";
import type { Campaign } from "@/types/database";
```

---

## Comments

- Code should be self-explanatory
- Comment non-obvious business logic only
- File-level JSDoc for complex modules (see `lib/timeline.ts` as example)
- Do not add narrating comments ("// increment counter")

---

## Database Changes

1. Append to `supabase/schema.sql` (bottom of file)
2. Use idempotent SQL
3. Update `types/database.ts`
4. Update `docs/database.md`
5. Apply manually in Supabase SQL Editor

---

## Git Conventions

- Do not commit `.env.local`, `secrets/`, or credentials
- Do not force-push to main
- Update docs with feature changes
- Follow existing commit message style (concise, why-focused)

---

## Testing

No test suite exists. When adding tests:
- Test `lib/` pure functions first
- Use descriptive test names reflecting business rules
- Priority: pacing math, timeline grouping, dashboard aggregation

---

## Linting

```bash
npm run lint    # ESLint with eslint-config-next
```

Known issues at handoff: 7 `react-hooks/set-state-in-effect` errors. Build passes despite lint errors.

---

## Further Reading

- [PROJECT_RULES.md](../PROJECT_RULES.md) — mandatory engineering rules
- [PROJECT_PRINCIPLES.md](./PROJECT_PRINCIPLES.md) — architectural principles (legacy doc, still valid)
- [CONTRIBUTING.md](./CONTRIBUTING.md) — contribution guidelines (legacy doc)
