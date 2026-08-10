-- Settings — Campaign Timeline: optional Evergreen section on generate.

create table if not exists public.timeline_settings (
  singleton boolean primary key default true check (singleton = true),
  include_evergreen boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.timeline_settings (singleton, include_evergreen)
values (true, false)
on conflict (singleton) do nothing;

alter table public.timeline_settings enable row level security;

drop policy if exists "Authenticated can read timeline_settings" on public.timeline_settings;
create policy "Authenticated can read timeline_settings"
  on public.timeline_settings for select to authenticated using (true);

drop policy if exists "Admins can manage timeline_settings" on public.timeline_settings;
create policy "Admins can manage timeline_settings"
  on public.timeline_settings for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

comment on table public.timeline_settings is
  'Singleton Campaign Timeline settings. include_evergreen controls the next Generate only.';

comment on column public.timeline_settings.include_evergreen is
  'When true, generateTimeline attaches an editable Evergreen section. Default template only — not persisted.';
