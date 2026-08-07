# Settings

Platform configuration hub.

**Route:** `/settings`  
**Access:** Admins only  

---

## Phase 1 — Dashboard pacing visibility

Controls which **pacing views** appear on:

- Dashboard Campaign Pacing cards  
- Campaign Pacing sidebar links and pages  

### Storage

Column on `pacing_views`:

```sql
show_pacing boolean not null default true
```

- `true` (default) → full pacing data on Dashboard + Campaign Pacing UI  
- `false` → Dashboard keeps an **empty placeholder card** (same slot count); Campaign Pacing nav/pages hide the view  
- Sync **ignores** this column and continues normally  
- No pacing data is deleted  

### Consumers

| Surface | Helper |
|---|---|
| Dashboard cards | `listActivePacingViews` via `loadPacingDashboardSummaries` (empty shell when OFF) |
| Sidebar pacing links | `listVisiblePacingViews` in `loadSidebarNavData` |
| Direct `/pacing/...` URLs | `redirectIfPacingViewHidden` → `/pacing` |

Visibility is **only** Settings. The old “hide when all Builder campaigns are inactive” rule was removed.

### Key files

| Path | Role |
|---|---|
| `app/(protected)/settings/page.tsx` | Settings UI |
| `app/(protected)/settings/actions.ts` | `setPacingViewShowPacing` |
| `lib/pacing/visibility.ts` | Shared visibility helpers |
| `supabase/migrations/20260805090000_pacing_views_show_pacing.sql` | Migration |

---

## Future sections (not built yet)

Tracker · Timeline · Campaign Status · Users · Notifications · Integrations · System  

Add new sections under `/settings` without changing the pacing visibility model.
