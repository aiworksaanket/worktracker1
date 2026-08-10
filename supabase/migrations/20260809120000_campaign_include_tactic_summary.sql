-- Campaign Timeline: per-campaign Tactic Summary flag.

alter table public.campaigns
  add column if not exists include_tactic_summary boolean not null default false;

comment on column public.campaigns.include_tactic_summary is
  'When true, generateTimeline prepends Tactic Summary for this campaign only. Default OFF.';
