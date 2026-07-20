# Work Tracker Design System

Product UI for campaign operations. Design serves the task — restrained surfaces, one accent, predictable chrome.

## Brand

- **Name:** Work Tracker (two words, always)
- **Primary:** `#8b0000` (`--primary`)
- **Ink:** `#191c1e` (`--foreground` / `--action`)
- **Canvas:** `#f7f9fb` (`--background`)
- **Surface:** `#ffffff` (`--card`)
- **Font:** Hanken Grotesk (sans), JetBrains Mono (data/mono)

## Color roles

| Token | Use |
|-------|-----|
| `--primary` | Active filters, critical emphasis, brand CTAs (login) |
| `--action` | Default solid buttons (black) for in-app primary actions |
| `--status-under` | Behind / under pace |
| `--status-on` | On pace / success tint |
| `--status-over` | Ahead / over pace |
| `--status-pending` | Soft primary tint for pending counts / selection |

Do not hard-code pastel hex for status. Prefer `bg-status-*` / `text-status-*` or `var(--status-*)`.

## Typography scale

| Role | Classes |
|------|---------|
| Page title | `text-lg font-bold` |
| Section label | `text-xs font-semibold tracking-wide text-muted-foreground` |
| Body | `text-sm` |
| Meta / table header | `text-xs font-semibold` (min 12px — avoid 9–10px) |
| KPI value | `text-lg lg:text-xl font-bold tabular-nums` |

Reserve uppercase + wide tracking for rare true category labels, not every field.

## Spacing & width

| Surface | Max width | Body padding | Density |
|---------|-----------|--------------|---------|
| Builder / Timeline | `1100px` | `px-8` | Comfortable (`gap-6`) |
| Dashboard / Pacing | `1440px` | `px-8` | Dense-comfortable (`gap-3`–`gap-4`) |
| Tracker | `1600px` | `px-8` | Dense board (`gap-4`) |

Radius default: `--radius: 0.375rem` (6px). Cards/panels: `rounded-lg`. Controls: `rounded` / `rounded-md`.

## Shared components

- `PageHeader` — sticky title + optional breadcrumbs/actions
- `Breadcrumbs` — nested pacing / deep pages
- `EmptyState` — title + next-step description
- `InlineAlert` — info / warning / error / success
- `OverflowMenu` — secondary row actions
- `DataTable` primitives — sticky header, hover rows
- `filterButtonVariants` — scope / region / tactic pills
- Toasts via `sonner` for save / sync / copy success

## Buttons

| Size | Height |
|------|--------|
| `xs` | 28px (`h-7`) |
| `sm` / `default` | 32px (`h-8`) |
| `lg` | 36px (`h-9`) |

- **default (`action`):** primary in-app actions (Update, Save)
- **outline / secondary / ghost:** secondary
- **primary color:** filters + brand-critical CTAs

## Navigation

- Sidebar active: `bg-primary/10 text-primary` (not solid red fill)
- Mobile: top bar + drawer under `md`
- Nested pages: breadcrumbs in `PageHeader`

## Motion

- Page enter: ~170ms ease-out, honor `prefers-reduced-motion`
- Interactive: 150ms color/shadow transitions
- Drag: opacity + border highlight; drop columns use ring + tint
