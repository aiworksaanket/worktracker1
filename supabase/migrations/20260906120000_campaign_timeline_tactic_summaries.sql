-- Persist Regular and Festive Tactic Summary lines edited in Timeline.
--
-- Additive + idempotent. Run MANUALLY in the Supabase SQL Editor.
-- Does NOT alter tracker items, campaign structures, or detailed tactic reports.
-- Copy-from does not copy these rows.

create table if not exists public.campaign_timeline_tactic_summaries (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns (id) on delete cascade,
  kind         text not null check (kind in ('regular', 'festive')),
  lines        jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (campaign_id, kind),
  constraint campaign_timeline_tactic_summaries_lines_array
    check (jsonb_typeof(lines) = 'array')
);

comment on table public.campaign_timeline_tactic_summaries is
  'Saved Regular / Festive Tactic Summary lines for Timeline. Not Tracker data.';

create index if not exists campaign_timeline_tactic_summaries_campaign_idx
  on public.campaign_timeline_tactic_summaries (campaign_id);

drop trigger if exists set_campaign_timeline_tactic_summaries_updated_at
  on public.campaign_timeline_tactic_summaries;
create trigger set_campaign_timeline_tactic_summaries_updated_at
  before update on public.campaign_timeline_tactic_summaries
  for each row execute function public.set_updated_at();

alter table public.campaign_timeline_tactic_summaries enable row level security;

drop policy if exists "Authenticated can read campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries;
create policy "Authenticated can read campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries
  for select to authenticated using (true);

drop policy if exists "Authenticated can insert campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries;
create policy "Authenticated can insert campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries
  for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries;
create policy "Authenticated can update campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries
  for update to authenticated using (true) with check (true);

drop policy if exists "Authenticated can delete campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries;
create policy "Authenticated can delete campaign_timeline_tactic_summaries"
  on public.campaign_timeline_tactic_summaries
  for delete to authenticated using (true);
