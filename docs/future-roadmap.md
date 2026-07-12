# Future Roadmap

Planned work, ideas, technical debt, and future integrations for Work Tracker.

---

## Short-Term (Next 1–3 months)

### Pacing expansion
- **Newcomer pacing view** — second `pacing_views` row, importer patterns, UI tab
- **Tactic detail page** — per-campaign table with budget, spent, pacing %, status
- **Dashboard pacing widget** — integrate overall pacing KPI into main dashboard
- **Scheduled sync** — Vercel cron or Supabase `pg_cron` for automatic sheet sync

### Campaign operations
- **Campaign copy flow** — use `copied_from_campaign_id` to duplicate structures + items
- **Locked campaign enforcement** — `status: "locked"` prevents tracker edits in UI
- **Archived campaign management** — filter archived campaigns, read-only view

### Infrastructure
- **Full Supabase RLS** — harden authorization at DB level beyond pacing admin policies
- **Remove in-code template fallback** — once P&S and ITTT confirmed stable in DB, delete `CAMPAIGN_TEMPLATES` from `lib/campaign-templates.ts`
- **Add `tsx` to devDependencies** — `npm run pacing:validate` currently requires `npx tsx`

---

## Medium-Term (3–6 months)

### Reporting & analytics
- **Multi-campaign pacing comparison** — side-by-side views across campaign types
- **Pacing alerts** — email/Slack when regions fall below 90% for N days
- **Enhanced dashboard** — trend lines for pacing over time, not just tracker go-live
- **Export pacing reports** — PDF/CSV export of current pacing state

### Campaign Builder
- **3P Tags full support** — specific UI handling if 3P Tags workflow differs
- **Bulk nameplate import** — CSV upload for nameplate library
- **Template versioning** — track template changes over time with diff view

### Timeline
- **Multi-language Timeline** — French reports for QUB/ATL regions
- **Scheduled timeline generation** — auto-generate and email weekly status reports
- **Timeline templates** — save edited report formats as reusable templates

### Tracker
- **Mobile-responsive Work Tracker** — touch-friendly drag-and-drop or tap-to-move
- **Bulk status update** — select multiple items and move together
- **Assignment** — assign tracker items to team members

---

## Long-Term (6+ months)

### Integrations
- **Ad platform APIs** — pull spend/impressions directly from Google Ads, Meta, etc. (reduce sheet dependency)
- **DMS/CM platform** — auto-import nameplate lists from content management system
- **Slack/Teams notifications** — real-time alerts for status changes and pacing thresholds
- **Google Sheets bidirectional** — write pacing status back to sheet (currently read-only)

### Automation
- **Auto-sync pacing on sheet change** — Google Apps Script webhook → Supabase edge function
- **Auto-generate timeline on go-live** — trigger report when region reaches fully live
- **Campaign lifecycle automation** — auto-archive campaigns past end date

### AI features
- **Pacing anomaly detection** — flag unusual spend patterns across regions
- **Timeline draft assistant** — suggest report wording from history patterns
- **Natural language dashboard queries** — "Which regions are behind on Social?"

### Platform
- **Multi-tenant** — support multiple brands beyond Toyota Canada
- **Audit dashboard** — comprehensive change log across all modules
- **API layer** — REST/GraphQL for external tool integration

---

## Known Improvements

| Area | Improvement | Priority |
|---|---|---|
| Pacing | Add Newcomer view + importer | High |
| Pacing | Scheduled sync (cron) | High |
| Dashboard | Pacing integration | High |
| Auth | Full RLS policies | Medium |
| Builder | Campaign copy flow | Medium |
| Tracker | Mobile responsive | Medium |
| Timeline | French language support | Low |
| Templates | Remove in-code fallback | Low |

---

## Technical Debt

| Item | Detail | Impact |
|---|---|---|
| `campaigns.campaign_type` is text | No FK to `campaign_types` — matched at query time | Data integrity risk |
| In-code template fallback | `CAMPAIGN_TEMPLATES` in `lib/campaign-templates.ts` | Duplication with DB |
| Partial RLS | Most tables rely on app-layer auth only | Security hardening needed |
| Manual schema migration | No migration runner or version tracking | Drift risk |
| Zustand unused | Listed in package.json but not used | Dead dependency |
| Legacy routes | `/campaigns/[id]/builder`, `/structure`, `/tracker` still exist | Navigation confusion |
| `tsx` not in devDependencies | Pacing validate script may fail without `npx tsx` | Dev experience |
| Structure pruning | Generation deletes obsolete structures (not purely additive) | Potential data loss if misconfigured |
| No automated tests | No test suite for business logic | Regression risk |
| Service account key rotation | No documented rotation schedule | Security |

---

## Ideas (Unprioritized)

- Dark mode toggle (CSS variables already support `.dark` variant)
- Keyboard shortcuts for tracker drag-and-drop
- Campaign comparison view (side-by-side progress)
- Nameplate image thumbnails in tracker cards
- Pacing forecast — project end-of-flight spend based on current rate
- Integration with Toyota internal SSO (SAML/OIDC)
- Offline-capable tracker with sync queue
- Custom report builder (drag-and-drop dashboard widgets)

---

## How to Update This Document

When planning new work:
1. Add items to the appropriate timeframe section
2. Move completed items to [changelog.md](./changelog.md)
3. Update [brain.md](./brain.md) Current Status section
4. Update relevant module doc (e.g. [pacing.md](./pacing.md) for pacing features)

When completing work:
1. Remove from Planned sections
2. Add version entry to changelog
3. Update brain.md status table (✅ or remove 🚧)
