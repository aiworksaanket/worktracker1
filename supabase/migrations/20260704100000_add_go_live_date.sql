-- Go Live Date (Work Tracker)
-- Stores the calendar date an item went live. Set automatically when status
-- becomes 'live'; editable from Live column. Cleared when leaving live.

alter table public.campaign_tracker_items
  add column if not exists go_live_date date;

-- Backfill existing live rows from the earliest live history event (Eastern).
update public.campaign_tracker_items cti
set go_live_date = sub.day
from (
  select distinct on (h.tracker_item_id)
    h.tracker_item_id,
    (h.created_at at time zone 'America/Toronto')::date as day
  from public.campaign_tracker_history h
  where h.new_status = 'live'
  order by h.tracker_item_id, h.created_at asc
) sub
where cti.id = sub.tracker_item_id
  and cti.status = 'live'
  and cti.go_live_date is null;
