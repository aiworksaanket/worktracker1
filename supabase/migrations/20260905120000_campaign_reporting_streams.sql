-- Festive / Cultural reporting streams: Timeline classification only.
--
-- Additive + idempotent. Run MANUALLY in the Supabase SQL Editor.
-- Does NOT alter tracker items, campaign structures, or Nameplate Groups.
--
-- Multiple streams per campaign are allowed (v1 UI uses one row).
-- Empty region / tactic / nameplate junctions mean "all" for that dimension.
-- Language junctions are required when the stream is enabled (enforced in app).

create table if not exists public.campaign_reporting_streams (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null references public.campaigns (id) on delete cascade,
  name         text not null,
  enabled      boolean not null default false,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (campaign_id, name)
);

comment on table public.campaign_reporting_streams is
  'User-named Timeline reporting streams (e.g. festive/cultural). Not Tracker data.';

create index if not exists campaign_reporting_streams_campaign_sort_idx
  on public.campaign_reporting_streams (campaign_id, sort_order);

create table if not exists public.campaign_reporting_stream_languages (
  stream_id    uuid not null references public.campaign_reporting_streams (id) on delete cascade,
  language_id  uuid not null references public.languages (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (stream_id, language_id)
);

create table if not exists public.campaign_reporting_stream_regions (
  stream_id    uuid not null references public.campaign_reporting_streams (id) on delete cascade,
  region_name  text not null,
  created_at   timestamptz not null default now(),
  primary key (stream_id, region_name)
);

create table if not exists public.campaign_reporting_stream_tactics (
  stream_id  uuid not null references public.campaign_reporting_streams (id) on delete cascade,
  tactic_id  uuid not null references public.tactics (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (stream_id, tactic_id)
);

create table if not exists public.campaign_reporting_stream_nameplates (
  stream_id     uuid not null references public.campaign_reporting_streams (id) on delete cascade,
  nameplate_id  uuid not null references public.nameplates (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (stream_id, nameplate_id)
);

drop trigger if exists set_campaign_reporting_streams_updated_at
  on public.campaign_reporting_streams;
create trigger set_campaign_reporting_streams_updated_at
  before update on public.campaign_reporting_streams
  for each row execute function public.set_updated_at();

alter table public.campaign_reporting_streams enable row level security;
alter table public.campaign_reporting_stream_languages enable row level security;
alter table public.campaign_reporting_stream_regions enable row level security;
alter table public.campaign_reporting_stream_tactics enable row level security;
alter table public.campaign_reporting_stream_nameplates enable row level security;

drop policy if exists "Authenticated can read campaign_reporting_streams"
  on public.campaign_reporting_streams;
create policy "Authenticated can read campaign_reporting_streams"
  on public.campaign_reporting_streams for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_reporting_streams"
  on public.campaign_reporting_streams;
create policy "Admins can manage campaign_reporting_streams"
  on public.campaign_reporting_streams for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_reporting_stream_languages"
  on public.campaign_reporting_stream_languages;
create policy "Authenticated can read campaign_reporting_stream_languages"
  on public.campaign_reporting_stream_languages for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_reporting_stream_languages"
  on public.campaign_reporting_stream_languages;
create policy "Admins can manage campaign_reporting_stream_languages"
  on public.campaign_reporting_stream_languages for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_reporting_stream_regions"
  on public.campaign_reporting_stream_regions;
create policy "Authenticated can read campaign_reporting_stream_regions"
  on public.campaign_reporting_stream_regions for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_reporting_stream_regions"
  on public.campaign_reporting_stream_regions;
create policy "Admins can manage campaign_reporting_stream_regions"
  on public.campaign_reporting_stream_regions for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_reporting_stream_tactics"
  on public.campaign_reporting_stream_tactics;
create policy "Authenticated can read campaign_reporting_stream_tactics"
  on public.campaign_reporting_stream_tactics for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_reporting_stream_tactics"
  on public.campaign_reporting_stream_tactics;
create policy "Admins can manage campaign_reporting_stream_tactics"
  on public.campaign_reporting_stream_tactics for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_reporting_stream_nameplates"
  on public.campaign_reporting_stream_nameplates;
create policy "Authenticated can read campaign_reporting_stream_nameplates"
  on public.campaign_reporting_stream_nameplates for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_reporting_stream_nameplates"
  on public.campaign_reporting_stream_nameplates;
create policy "Admins can manage campaign_reporting_stream_nameplates"
  on public.campaign_reporting_stream_nameplates for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
