-- Pacing sync: track who triggered, allow any authenticated team member to sync.

alter table public.pacing_sync_runs
  add column if not exists triggered_by uuid references public.profiles (id) on delete set null;

create index if not exists idx_pacing_sync_runs_status_started
  on public.pacing_sync_runs (status, started_at desc);

-- Sync writes (campaign rows + rollups + run log) are team-accessible.
-- Sync remains gated in app code by auth + PACING_LIVE_SYNC_ENABLED.

drop policy if exists "Admins can manage pacing_sync_runs" on public.pacing_sync_runs;
drop policy if exists "Authenticated can manage pacing_sync_runs" on public.pacing_sync_runs;
create policy "Authenticated can manage pacing_sync_runs"
  on public.pacing_sync_runs for all to authenticated
  using (true) with check (true);

drop policy if exists "Admins can manage pacing_campaign_rows" on public.pacing_campaign_rows;
drop policy if exists "Authenticated can manage pacing_campaign_rows" on public.pacing_campaign_rows;
create policy "Authenticated can manage pacing_campaign_rows"
  on public.pacing_campaign_rows for all to authenticated
  using (true) with check (true);

drop policy if exists "Admins can manage pacing_region_rollups" on public.pacing_region_rollups;
drop policy if exists "Authenticated can manage pacing_region_rollups" on public.pacing_region_rollups;
create policy "Authenticated can manage pacing_region_rollups"
  on public.pacing_region_rollups for all to authenticated
  using (true) with check (true);

drop policy if exists "Admins can manage pacing_view_rollups" on public.pacing_view_rollups;
drop policy if exists "Authenticated can manage pacing_view_rollups" on public.pacing_view_rollups;
create policy "Authenticated can manage pacing_view_rollups"
  on public.pacing_view_rollups for all to authenticated
  using (true) with check (true);
