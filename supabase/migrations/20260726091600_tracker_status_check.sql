-- Add CHECK constraint for campaign_tracker_items.status.
-- Aborts safely if any invalid status values exist (does not modify rows).

do $$
declare
  bad_count integer;
  sample text;
begin
  select count(*) into bad_count
  from public.campaign_tracker_items
  where status is null
     or status not in ('pending', 'approval_pending', 'live');

  if bad_count > 0 then
    select string_agg(distinct status, ', ' order by status)
      into sample
    from public.campaign_tracker_items
    where status is null
       or status not in ('pending', 'approval_pending', 'live');

    raise exception
      'Cannot add campaign_tracker_items_status_check: % row(s) have invalid status (%). Fix data before re-running.',
      bad_count,
      coalesce(sample, 'NULL');
  end if;
end
$$;

alter table public.campaign_tracker_items
  drop constraint if exists campaign_tracker_items_status_check;

alter table public.campaign_tracker_items
  add constraint campaign_tracker_items_status_check
  check (status in ('pending', 'approval_pending', 'live'));
