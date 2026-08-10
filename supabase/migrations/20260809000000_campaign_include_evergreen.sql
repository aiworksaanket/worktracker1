-- Campaign Timeline: per-campaign Evergreen flag (replaces global timeline_settings).

alter table public.campaigns
  add column if not exists include_evergreen boolean not null default false;

comment on column public.campaigns.include_evergreen is
  'When true, generateTimeline prepends Evergreen for this campaign only. Default OFF.';

-- Remove singleton global settings — campaigns.include_evergreen is the only source of truth.
drop table if exists public.timeline_settings cascade;
