-- Nameplate Groups: organizational/filtering layer for Campaign Builder.
--
-- Additive + idempotent. Run MANUALLY in the Supabase SQL Editor.
-- Does NOT alter nameplates, campaign structures, tracker items, or templates.
-- Existing nameplates with no membership appear as Unassigned in the UI.
--
-- Model:
--   Campaign Type  ↔  Nameplate Group  ↔  Nameplate
-- Nameplate remains the operational entity (structure / tracker / status).

create table if not exists public.nameplate_groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

comment on table public.nameplate_groups is
  'Organizational buckets for the global nameplate library. Not part of campaign structure.';

create table if not exists public.nameplate_group_members (
  group_id      uuid not null references public.nameplate_groups (id) on delete cascade,
  nameplate_id  uuid not null references public.nameplates (id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (group_id, nameplate_id)
);

comment on table public.nameplate_group_members is
  'Many-to-many: one nameplate may belong to several groups; membership is not a duplicate nameplate.';

create index if not exists nameplate_group_members_nameplate_id_idx
  on public.nameplate_group_members (nameplate_id);

create table if not exists public.campaign_type_nameplate_groups (
  campaign_type_id  uuid not null references public.campaign_types (id) on delete cascade,
  group_id          uuid not null references public.nameplate_groups (id) on delete cascade,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now(),
  primary key (campaign_type_id, group_id)
);

comment on table public.campaign_type_nameplate_groups is
  'Which nameplate groups Campaign Builder offers for a campaign type. Changing this does not rewrite existing campaigns.';

create index if not exists campaign_type_nameplate_groups_group_id_idx
  on public.campaign_type_nameplate_groups (group_id);

drop trigger if exists set_nameplate_groups_updated_at on public.nameplate_groups;
create trigger set_nameplate_groups_updated_at
  before update on public.nameplate_groups
  for each row execute function public.set_updated_at();

alter table public.nameplate_groups enable row level security;
alter table public.nameplate_group_members enable row level security;
alter table public.campaign_type_nameplate_groups enable row level security;

drop policy if exists "Authenticated can read nameplate_groups" on public.nameplate_groups;
create policy "Authenticated can read nameplate_groups"
  on public.nameplate_groups for select to authenticated using (true);

drop policy if exists "Admins can manage nameplate_groups" on public.nameplate_groups;
create policy "Admins can manage nameplate_groups"
  on public.nameplate_groups for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read nameplate_group_members" on public.nameplate_group_members;
create policy "Authenticated can read nameplate_group_members"
  on public.nameplate_group_members for select to authenticated using (true);

drop policy if exists "Admins can manage nameplate_group_members" on public.nameplate_group_members;
create policy "Admins can manage nameplate_group_members"
  on public.nameplate_group_members for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_type_nameplate_groups"
  on public.campaign_type_nameplate_groups;
create policy "Authenticated can read campaign_type_nameplate_groups"
  on public.campaign_type_nameplate_groups for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_nameplate_groups"
  on public.campaign_type_nameplate_groups;
create policy "Admins can manage campaign_type_nameplate_groups"
  on public.campaign_type_nameplate_groups for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
