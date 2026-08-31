-- Campaign Status -> Google Sheets sync: per-campaign spreadsheet mapping.
--
-- Additive + idempotent. Run MANUALLY in the Supabase SQL Editor.
-- No existing table is modified. A campaign with no row here simply has no
-- linked Google Sheet (feature inactive for that campaign).
--
-- Source-of-truth model (unchanged):
--   Campaign Builder = structure
--   Tracker          = operational status + go-live dates
--   Campaign Status  = read-only projection over Tracker
--   Google Sheet     = synchronized, client-facing OUTPUT (never source of truth)

create table if not exists public.campaign_status_sheets (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null unique
                        references public.campaigns (id) on delete cascade,
  -- Google spreadsheet identity. Resolved server-side only; never trusted from
  -- the browser. One sheet per campaign — never search Drive by name.
  spreadsheet_id      text not null,
  spreadsheet_url     text,
  -- Stable hash of the Campaign Builder projection the sheet was last built
  -- for. Drift between this and the current Builder structure triggers the
  -- mismatch review flow before any structural write.
  structure_signature text,
  last_synced_at      timestamptz,
  -- never | pending | success | failed
  last_sync_status    text not null default 'never',
  last_sync_error     text,
  created_by          uuid references public.profiles (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint campaign_status_sheets_last_sync_status_check
    check (last_sync_status in ('never', 'pending', 'success', 'failed'))
);

comment on table public.campaign_status_sheets is
  'Per-campaign Google Sheet mapping + sync state for the Campaign Status live sync. The sheet is a client-facing OUTPUT; Tracker remains the status source of truth.';

-- Keep updated_at fresh (reuses the shared trigger function).
drop trigger if exists set_campaign_status_sheets_updated_at
  on public.campaign_status_sheets;
create trigger set_campaign_status_sheets_updated_at
  before update on public.campaign_status_sheets
  for each row execute function public.set_updated_at();

alter table public.campaign_status_sheets enable row level security;

-- Read: any authenticated user (Campaign Status is visible to the team).
drop policy if exists "Authenticated can read campaign_status_sheets"
  on public.campaign_status_sheets;
create policy "Authenticated can read campaign_status_sheets"
  on public.campaign_status_sheets for select to authenticated using (true);

-- Write: any authenticated user, mirroring pacing_sync_runs. Row creation and
-- structure changes are additionally gated in app code by requireAdmin();
-- data-only status sync (last_sync_* updates) is operational (requireUser),
-- matching the Tracker permission model.
drop policy if exists "Admins can manage campaign_status_sheets"
  on public.campaign_status_sheets;
drop policy if exists "Authenticated can manage campaign_status_sheets"
  on public.campaign_status_sheets;
create policy "Authenticated can manage campaign_status_sheets"
  on public.campaign_status_sheets for all to authenticated
  using (true) with check (true);
