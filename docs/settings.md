# Settings

Platform configuration hub with **one subsection per product area**.

**Route:** `/settings` → redirects to first subsection  
**Access:** Admins only  

---

## Structure

| Subsection | Route | Status |
|---|---|---|
| Campaign Pacing | `/settings/campaign-pacing` | Display names + Show Pacing |
| Campaign Timeline | `/settings/campaign-timeline` | Include Evergreen Timeline (default OFF) |

`/settings` redirects to Campaign Pacing.

Shared layout: left **Sections** nav + content panel (`app/(protected)/settings/layout.tsx`).

---

## Campaign Pacing settings

Controls **display names** and which **pacing views** appear on:

- Dashboard Campaign Pacing cards  
- Campaign Pacing sidebar links and pages  

### Storage

Column on `pacing_views`:

```sql
label text not null          -- display name (sidebar, Dashboard, pacing pages)
show_pacing boolean not null default true
```

- `label` → editable in **Settings → Campaign Pacing** (admin only). Does not change sync slug or `campaign_type`.  
- `true` (default) → full pacing data on Dashboard + Campaign Pacing UI  
- `false` → Dashboard keeps an **empty placeholder card** (same slot count); Campaign Pacing nav/pages hide the view  
- Sync **ignores** `show_pacing` and uses `campaign_type` + `slug`  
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
| `app/(protected)/settings/layout.tsx` | Admin gate + section nav shell |
| `app/(protected)/settings/campaign-pacing/page.tsx` | Campaign Pacing UI |
| `app/(protected)/settings/actions.ts` | `setPacingViewLabel`, `setPacingViewShowPacing` |
| `lib/settings/sections.ts` | Subsection registry |
| `lib/pacing/visibility.ts` | Shared visibility helpers |
| `supabase/migrations/20260805090000_pacing_views_show_pacing.sql` | Migration |

---

## Campaign Timeline settings

Per-campaign optional sections on the next **Generate** for that campaign.

### Storage

```sql
campaigns.include_tactic_summary boolean not null default false
campaigns.include_evergreen boolean not null default false
```

- Default **OFF** for all campaigns (including existing rows after migration).
- When enabled for an **explicitly selected campaign**, `generateTimeline` prepends:
  1. **Tactic Summary** (when `include_tactic_summary`) — ITTT or Newcomer tactic lines only
  2. **Trafficking Status** (when Summary ON) — separate `TimelineReport.traffickingStatus` block
  3. **Evergreen** (when `include_evergreen`)
  4. Normal tactic timelines (unchanged)
- Type-wide / multi-campaign generates never include optional sections.
- Toggling a setting does not modify an already-open Timeline preview.
- New campaigns and copy-from campaigns default OFF for both flags.

### Tactic Summary templates

| Campaign type | Lines |
|---|---|
| ITTT / GIAG | Evergreen Display Banners (+ date), Demand Gen, Social, Offer Display, Digital Videos, Offer Cricket Videos, Offer DOOHs & Fantuan Banners |
| Newcomer | Evergreen Display Banners (+ date), Social, Offer Display, Digital Videos |
| P&S / other | No template — setting has no effect |

When Summary is ON, **Trafficking Status** is generated separately (not inside Summary regions):

```
Trafficking Status:
[TDA] Toyota - {Campaign} - Regional Trafficking Status
```

Trafficking Status is editable text only. Users paste Google Sheet links manually in the Timeline editor. No URL storage or validation.

### Key files

| Path | Role |
|---|---|
| `app/(protected)/settings/campaign-timeline/page.tsx` | Settings UI |
| `app/(protected)/settings/actions.ts` | `setCampaignIncludeTacticSummary`, `setCampaignIncludeEvergreen` |
| `lib/timeline/settings.ts` | List campaigns grouped by type |
| `lib/timeline/tactic-summary-template.ts` | ITTT / Newcomer line definitions |
| `lib/timeline/tactic-summary-generator.ts` | Tactic Summary tactic + Trafficking Status block |
| `lib/timeline/render-sections.ts` | Section order + compact spacing for Summary → Trafficking → Evergreen |
| `lib/timeline/evergreen-template.ts` | Evergreen region rows by campaign type |
| `lib/timeline/evergreen-generator.ts` | Default Evergreen template |
| `supabase/migrations/20260809120000_campaign_include_tactic_summary.sql` | Tactic Summary column |
| `supabase/migrations/20260809000000_campaign_include_evergreen.sql` | Evergreen column |

---

## Future sections

Tracker · Campaign Status · Users · Notifications · Integrations · System  

Add new routes under `/settings/<area>` and register them in `lib/settings/sections.ts`.
