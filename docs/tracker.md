# Tracker

Kanban board for campaign execution status.

**Routes:** `/tracker` (picker) → `/campaigns/[id]/tracker`

---

## What

Each tracker row is one **nameplate × language** under a **structure** (region + tactic + variant).

Statuses:

| Status | Meaning | Counts as done? |
|---|---|---|
| `pending` | Not started | No |
| `approval_pending` | Waiting approval (Social) | No |
| `live` | In market | Yes |

Progress formula everywhere: **live / total**.

---

## How updates work (current)

1. User drags chips/cards in `tracker-workspace.tsx`
2. Changes stay local until **Update / Save**
3. Save calls Server Action `updateTrackerItemStatuses`
4. Server validates enums, UUIDs, campaign ownership, archived read-only
5. Entering `live` sets `go_live_date` to campaign “today” (Eastern Canada calendar)
6. Leaving `live` clears `go_live_date`
7. Postgres trigger writes `campaign_tracker_history`

Change Date for live items: `updateTrackerGoLiveDates`.

Campaign Active/Inactive/Archived (admin UI): `updateCampaignStatus`.

---

## Campaign lifecycle vs tracker

| Campaign status | Tracker |
|---|---|
| Active | Editable |
| Inactive (`locked`) | Editable; hidden from Dashboard |
| Archived | **Read-only** |

---

## Important rules

- Do not invent new status strings — DB CHECK enforces the three values.
- Do not write history rows from app code for normal updates.
- Archived campaigns reject tracker writes on the server.

---

## Related

- UI: `components/tracker-workspace.tsx`
- Actions: `app/(protected)/tracker/actions.ts`
- Visibility: `lib/campaign-visibility.ts`
- Business rules: [business-rules.md](./business-rules.md)
