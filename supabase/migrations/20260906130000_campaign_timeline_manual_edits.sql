-- Persist manually added Timeline tactics and the saved tactic/summary order.
--
-- Additive + idempotent. Run MANUALLY in the Supabase SQL Editor.
-- Does NOT alter tracker items or generated Tracker-based tactic content.
-- Copy-from does not copy these rows.

create table if not exists public.campaign_timeline_manual_edits (
  campaign_id     uuid primary key references public.campaigns (id) on delete cascade,
  manual_tactics  jsonb not null default '[]'::jsonb,
  tactic_order    jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint campaign_timeline_manual_edits_tactics_array
    check (jsonb_typeof(manual_tactics) = 'array'),
  constraint campaign_timeline_manual_edits_order_array
    check (jsonb_typeof(tactic_order) = 'array')
);

comment on table public.campaign_timeline_manual_edits is
  'Manually added Timeline tactics plus saved section order. Not Tracker data.';

drop trigger if exists set_campaign_timeline_manual_edits_updated_at
  on public.campaign_timeline_manual_edits;
create trigger set_campaign_timeline_manual_edits_updated_at
  before update on public.campaign_timeline_manual_edits
  for each row execute function public.set_updated_at();

alter table public.campaign_timeline_manual_edits enable row level security;

drop policy if exists "Authenticated can read campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits;
create policy "Authenticated can read campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits
  for select to authenticated using (true);

drop policy if exists "Authenticated can insert campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits;
create policy "Authenticated can insert campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits
  for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits;
create policy "Authenticated can update campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits
  for update to authenticated using (true) with check (true);

drop policy if exists "Authenticated can delete campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits;
create policy "Authenticated can delete campaign_timeline_manual_edits"
  on public.campaign_timeline_manual_edits
  for delete to authenticated using (true);
