-- Settings Phase 1: UI visibility for pacing views (Dashboard + Campaign Pacing).
-- Does NOT affect sync — sync continues to use pacing_views.active only.

alter table public.pacing_views
  add column if not exists show_pacing boolean not null default true;

comment on column public.pacing_views.show_pacing is
  'When false, hide this view from Dashboard pacing cards and Campaign Pacing UI. Sync still runs.';
