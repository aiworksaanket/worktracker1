# Dashboard

Overall campaign progress for active work.

**Route:** `/dashboard`

---

## What

Dashboard aggregates tracker items into KPIs and charts:

- Overall progress (live / total)
- Breakdowns by region / tactic / etc. (see `lib/dashboard-stats.ts` and dashboard UI)

---

## Which campaigns appear

A campaign is included only when:

1. `campaigns.status === 'active'` (not Inactive/locked, not Archived)  
2. Its campaign type is active (when a type row exists)

Logic: `lib/campaign-visibility.ts` + dashboard loaders.

---

## Data source

Dashboard reads **Work Tracker** data (`campaign_tracker_items`), not pacing Sheets data.

Pacing is a separate module.

---

## Related

- UI: `components/dashboard-client.tsx`, `dashboard-charts.tsx`
- Stats: `lib/dashboard-stats.ts`
- Page: `app/(protected)/dashboard/page.tsx`
