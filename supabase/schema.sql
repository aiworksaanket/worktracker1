-- Campaign Operations Tracker — Part 1 schema
--
-- Run this MANUALLY in the Supabase SQL Editor (Dashboard -> SQL Editor).
-- Migrations are intentionally NOT run automatically.
--
-- Scope (Part 1): authentication + role-based access only.
-- Users are created manually in Supabase Auth; a matching `profiles` row is
-- created here. Tracker tables are added in later phases.

-- ===========================================================================
-- LIVE DB DRIFT LOG
--
-- This file is the CANONICAL SOURCE OF TRUTH for the database structure.
-- Each entry records a reconciliation between this file and the live
-- production database (project: puvkcziwfrulxzugtoys / "Worktracker").
--
-- ---------------------------------------------------------------------------
-- 2026-06-26 — Reconcile campaign_tracker_items with live production schema
--
-- Type: DOCUMENTATION ONLY. No production data was modified, and no tables
--       were created or dropped in the live database during this update.
--       The live DB was introspected (read-only) and this file was edited to
--       match it exactly.
--
-- What differed (this file BEFORE → live database):
--   1. Column `campaign_tracker_items.campaign_structure_id` existed in the
--      live DB (uuid NOT NULL, FK → campaign_structures.id) but was MISSING
--      from this file. The entire application reads/writes this column, so the
--      file could not recreate the real schema.
--   2. The unique index on campaign_tracker_items differed:
--        - This file declared `uniq_campaign_tracker_item`
--          on (campaign_id, nameplate_id, language_id)  — NOT present in live.
--        - The live DB has `uniq_campaign_tracker_item_v2`
--          on (campaign_structure_id, nameplate_id, language_id).
--
-- Why it changed:
--   The tracker was migrated so that execution state is scoped per
--   campaign_structure (Region + Tactic) rather than per campaign. The column
--   and the v2 unique index were added directly in the live DB during that
--   migration but never back-ported into this file.
--
-- Fix applied here:
--   - Added `campaign_structure_id` (NOT NULL, FK) to the
--     campaign_tracker_items table definition.
--   - Replaced the outdated unique index with `uniq_campaign_tracker_item_v2`.
--   - Added an idempotent reconciliation block so an older database can be
--     brought forward manually without error (run by hand if ever needed).
--
-- Verified: after this edit, schema.sql matches the live database structure
--   (tables, columns, constraints, indexes, RLS policies, triggers, enums).
-- ===========================================================================

-- 1. Role enum: admin (full access) | team (limited access).
do $$
begin
  if not exists (select 1 from pg_type where typname = 'user_role') then
    create type public.user_role as enum ('admin', 'team');
  end if;
end
$$;

-- 2. profiles table, linked 1:1 to auth.users.
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  role public.user_role not null default 'team',
  created_at timestamptz not null default now()
);

-- 3. Row Level Security.
alter table public.profiles enable row level security;

-- Authenticated users can read their own profile (used by server-side
-- session/profile fetch). Recreate idempotently.
drop policy if exists "Users can view own profile" on public.profiles;
create policy "Users can view own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

-- Users can update their own profile (name only, in practice).
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Prevent role self-escalation from authenticated app sessions.
-- service_role / SQL Editor (no JWT) can still change role. See migration
-- 20260726091500_lock_profile_role.sql for the canonical definition.
create or replace function public.prevent_profile_role_change_from_app()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  jwt_role text;
begin
  if new.role is not distinct from old.role then
    return new;
  end if;
  if current_setting('app.allow_profile_role_change', true) = 'true' then
    return new;
  end if;
  jwt_role := coalesce(auth.jwt() ->> 'role', '');
  if jwt_role = 'service_role' then
    return new;
  end if;
  if auth.uid() is null and jwt_role = '' then
    return new;
  end if;
  raise exception 'profiles.role cannot be changed from the application session'
    using errcode = '42501';
end;
$$;

drop trigger if exists trg_prevent_profile_role_change_from_app on public.profiles;
create trigger trg_prevent_profile_role_change_from_app
  before update on public.profiles
  for each row
  execute function public.prevent_profile_role_change_from_app();

revoke update on table public.profiles from authenticated;
grant update (full_name) on table public.profiles to authenticated;

-- NOTE: Inserts/role changes are performed by an admin via the Supabase
-- dashboard or the service role key (which bypasses RLS). No public insert
-- policy is defined so the `team`/`admin` role cannot be self-assigned.

-- ---------------------------------------------------------------------------
-- Manual user setup example (run after creating a user in Auth -> Users):
--
--   insert into public.profiles (id, full_name, role)
--   values ('<auth-user-uuid>', 'Jane Doe', 'admin');
-- ---------------------------------------------------------------------------


-- ===========================================================================
-- Part 2 — Campaign Foundation
--
-- Data structure for the tracker. NO tracker UI / drag-and-drop here.
-- RLS: authenticated users get READ access only. No insert/update/delete
-- policies and no public (anon) access. Mutations are performed via the
-- service role / dashboard until write flows are designed in a later phase.
-- ===========================================================================

-- Campaign lifecycle status. Stored as text (with a check) per spec; an enum
-- is also defined in types for the typed client.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'campaign_status') then
    create type public.campaign_status as enum ('active', 'locked', 'archived');
  end if;
end
$$;

-- 1. campaigns
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  -- Version 1 only supports 'P&S'; kept as text for future flexibility.
  campaign_type text not null default 'P&S',
  start_date date,
  end_date date,
  status public.campaign_status not null default 'active',
  include_evergreen boolean not null default false,
  include_tactic_summary boolean not null default false,
  -- Self-reference for the future "copy campaign" feature (not built yet).
  copied_from_campaign_id uuid references public.campaigns (id) on delete set null,
  created_at timestamptz not null default now()
);

-- 2. tactics (global library)
create table if not exists public.tactics (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 3. regions (global library) — no seed data yet
create table if not exists public.regions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4. languages (global library) — no seed data yet
create table if not exists public.languages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. nameplates (global library) — no seed data yet
create table if not exists public.nameplates (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- Row Level Security: enable + authenticated read-only on all Part 2 tables.
alter table public.campaigns enable row level security;
alter table public.tactics enable row level security;
alter table public.regions enable row level security;
alter table public.languages enable row level security;
alter table public.nameplates enable row level security;

drop policy if exists "Authenticated can read campaigns" on public.campaigns;
create policy "Authenticated can read campaigns"
  on public.campaigns for select to authenticated using (true);

-- Part 3: authenticated users can create campaigns (copy-from flow).
-- Still no update/delete policies (lifecycle + role rules come later).
drop policy if exists "Authenticated can create campaigns" on public.campaigns;
create policy "Authenticated can create campaigns"
  on public.campaigns for insert to authenticated with check (true);

drop policy if exists "Authenticated can read tactics" on public.tactics;
create policy "Authenticated can read tactics"
  on public.tactics for select to authenticated using (true);

drop policy if exists "Authenticated can read regions" on public.regions;
create policy "Authenticated can read regions"
  on public.regions for select to authenticated using (true);

drop policy if exists "Authenticated can read languages" on public.languages;
create policy "Authenticated can read languages"
  on public.languages for select to authenticated using (true);

drop policy if exists "Authenticated can read nameplates" on public.nameplates;
create policy "Authenticated can read nameplates"
  on public.nameplates for select to authenticated using (true);

-- ===========================================================================
-- Part 4 — Global Libraries (Languages, Nameplates)
--
-- Authenticated users can INSERT and UPDATE these library rows. Update enables
-- soft delete (set active = false); records are never hard-deleted, so NO
-- delete policies are defined.
-- ===========================================================================

drop policy if exists "Authenticated can create languages" on public.languages;
create policy "Authenticated can create languages"
  on public.languages for insert to authenticated with check (true);

drop policy if exists "Authenticated can update languages" on public.languages;
create policy "Authenticated can update languages"
  on public.languages for update to authenticated using (true) with check (true);

drop policy if exists "Authenticated can create nameplates" on public.nameplates;
create policy "Authenticated can create nameplates"
  on public.nameplates for insert to authenticated with check (true);

drop policy if exists "Authenticated can update nameplates" on public.nameplates;
create policy "Authenticated can update nameplates"
  on public.nameplates for update to authenticated using (true) with check (true);

-- ===========================================================================
-- Part 6 — Campaign Structure Builder
--
-- Unique index: a campaign cannot have the same tactic+region combination
-- more than once. `create unique index if not exists` is idempotent.
-- ===========================================================================

create unique index if not exists uniq_campaign_structures_tactic_region
  on public.campaign_structures (campaign_id, tactic_id, region_name);

-- NOTE: The index above is obsolete once variant support is applied (see
-- Phase V2 below). Fresh installs that run the full schema still create it
-- briefly; Phase V2 drops it and replaces with uq_campaign_structure_variant.
-- Live DBs must apply migration 20260724120000_drop_obsolete_structure_unique.

-- ===========================================================================
-- Part 5 — Campaign Structure Foundation
--
-- Three tables that model the tracker hierarchy:
--   Campaign → campaign_structures (Campaign + Tactic + Region)
--            → campaign_structure_languages
--            → campaign_structure_nameplates
--
-- region_name is stored as plain text (not a FK) because regions may change
-- frequently and flexibility is preferred over referential rigidity.
--
-- RLS: authenticated users may SELECT, INSERT, and UPDATE all three tables.
-- No DELETE policies are defined (soft management deferred to a later phase).
-- ===========================================================================

-- 1. campaign_structures -------------------------------------------------------
create table if not exists public.campaign_structures (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null references public.campaigns (id),
  tactic_id           uuid not null references public.tactics (id),
  region_name         text not null,
  created_at          timestamptz not null default now()
);

alter table public.campaign_structures enable row level security;

drop policy if exists "Authenticated can read campaign_structures" on public.campaign_structures;
create policy "Authenticated can read campaign_structures"
  on public.campaign_structures for select to authenticated using (true);

drop policy if exists "Authenticated can create campaign_structures" on public.campaign_structures;
create policy "Authenticated can create campaign_structures"
  on public.campaign_structures for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_structures" on public.campaign_structures;
create policy "Authenticated can update campaign_structures"
  on public.campaign_structures for update to authenticated using (true) with check (true);

-- 2. campaign_structure_languages ----------------------------------------------
create table if not exists public.campaign_structure_languages (
  id                      uuid primary key default gen_random_uuid(),
  campaign_structure_id   uuid not null references public.campaign_structures (id),
  language_id             uuid not null references public.languages (id),
  created_at              timestamptz not null default now()
);

alter table public.campaign_structure_languages enable row level security;

drop policy if exists "Authenticated can read campaign_structure_languages" on public.campaign_structure_languages;
create policy "Authenticated can read campaign_structure_languages"
  on public.campaign_structure_languages for select to authenticated using (true);

drop policy if exists "Authenticated can create campaign_structure_languages" on public.campaign_structure_languages;
create policy "Authenticated can create campaign_structure_languages"
  on public.campaign_structure_languages for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_structure_languages" on public.campaign_structure_languages;
create policy "Authenticated can update campaign_structure_languages"
  on public.campaign_structure_languages for update to authenticated using (true) with check (true);

-- 3. campaign_structure_nameplates ---------------------------------------------
create table if not exists public.campaign_structure_nameplates (
  id                      uuid primary key default gen_random_uuid(),
  campaign_structure_id   uuid not null references public.campaign_structures (id),
  nameplate_id            uuid not null references public.nameplates (id),
  created_at              timestamptz not null default now()
);

alter table public.campaign_structure_nameplates enable row level security;

drop policy if exists "Authenticated can read campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Authenticated can read campaign_structure_nameplates"
  on public.campaign_structure_nameplates for select to authenticated using (true);

drop policy if exists "Authenticated can create campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Authenticated can create campaign_structure_nameplates"
  on public.campaign_structure_nameplates for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Authenticated can update campaign_structure_nameplates"
  on public.campaign_structure_nameplates for update to authenticated using (true) with check (true);

-- Seed data: default tactics only (idempotent via unique name).
insert into public.tactics (name)
values
  ('Display'),
  ('Demand Gen'),
  ('YouTube'),
  ('Social'),
  ('3P Tags')
on conflict (name) do nothing;

-- ===========================================================================
-- Part 9A — Tracker Execution State
--
-- campaign_tracker_items stores one row per (campaign_structure, nameplate,
-- language) combination — i.e. execution state is scoped per Region + Tactic
-- via campaign_structure_id. Status starts as 'pending'; 'live' is set when the
-- item goes live. Kept separate from structure tables so structural edits and
-- execution state evolve independently.
--
-- status is stored as text for future flexibility
-- (e.g. approval_pending, qa_completed).
-- ===========================================================================

-- NOTE: `campaign_structure_id` scopes execution state to a specific
-- Region + Tactic (campaign_structures row). It is declared last to match the
-- live column order (it was added to production after the original table).
create table if not exists public.campaign_tracker_items (
  id                    uuid primary key default gen_random_uuid(),
  campaign_id           uuid not null references public.campaigns (id),
  nameplate_id          uuid not null references public.nameplates (id),
  language_id           uuid not null references public.languages (id),
  status                text not null default 'pending',
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  campaign_structure_id uuid not null references public.campaign_structures (id),
  go_live_date          date
);

-- Reconciliation (idempotent): bring an older database forward to match live.
-- Safe to run by hand; on the current production DB every statement is a no-op
-- because the column, FK, and v2 index already exist.
alter table public.campaign_tracker_items
  add column if not exists campaign_structure_id uuid references public.campaign_structures (id);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'campaign_tracker_items_campaign_structure_id_fkey'
  ) then
    alter table public.campaign_tracker_items
      add constraint campaign_tracker_items_campaign_structure_id_fkey
      foreign key (campaign_structure_id) references public.campaign_structures (id);
  end if;
end
$$;

-- One tracker item per (campaign_structure, nameplate, language) combination.
-- Live index name is `uniq_campaign_tracker_item_v2`. The pre-migration index
-- `uniq_campaign_tracker_item` (campaign_id, nameplate_id, language_id) is not
-- present in production; drop it if a legacy DB still has it.
drop index if exists uniq_campaign_tracker_item;
create unique index if not exists uniq_campaign_tracker_item_v2
  on public.campaign_tracker_items (campaign_structure_id, nameplate_id, language_id);

alter table public.campaign_tracker_items enable row level security;

drop policy if exists "Authenticated can read campaign_tracker_items" on public.campaign_tracker_items;
create policy "Authenticated can read campaign_tracker_items"
  on public.campaign_tracker_items for select to authenticated using (true);

drop policy if exists "Authenticated can create campaign_tracker_items" on public.campaign_tracker_items;
create policy "Authenticated can create campaign_tracker_items"
  on public.campaign_tracker_items for insert to authenticated with check (true);

drop policy if exists "Authenticated can update campaign_tracker_items" on public.campaign_tracker_items;
create policy "Authenticated can update campaign_tracker_items"
  on public.campaign_tracker_items for update to authenticated using (true) with check (true);

-- Trigger: auto-set updated_at on every UPDATE (database-managed).
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists set_campaign_tracker_items_updated_at on public.campaign_tracker_items;
create trigger set_campaign_tracker_items_updated_at
  before update on public.campaign_tracker_items
  for each row
  execute procedure public.set_updated_at();

-- ===========================================================================
-- Part 10 — Final V1 Package
-- ===========================================================================

-- Allow admin users to update campaign status (active → locked → archived).
-- The role check reads from profiles at the time of each DML statement.
drop policy if exists "Admins can update campaigns" on public.campaigns;
create policy "Admins can update campaigns"
  on public.campaigns for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- History table: one append-only row per tracker status change.
-- No UPDATE or DELETE policies — history is immutable.
create table if not exists public.campaign_tracker_history (
  id              uuid primary key default gen_random_uuid(),
  campaign_id     uuid not null references public.campaigns (id),
  tracker_item_id uuid not null references public.campaign_tracker_items (id),
  nameplate_id    uuid not null references public.nameplates (id),
  language_id     uuid not null references public.languages (id),
  old_status      text not null,
  new_status      text not null,
  changed_by      uuid references public.profiles (id),
  created_at      timestamptz not null default now()
);

alter table public.campaign_tracker_history enable row level security;

drop policy if exists "Authenticated can read campaign_tracker_history" on public.campaign_tracker_history;
create policy "Authenticated can read campaign_tracker_history"
  on public.campaign_tracker_history for select to authenticated using (true);

drop policy if exists "Authenticated can create campaign_tracker_history" on public.campaign_tracker_history;
create policy "Authenticated can create campaign_tracker_history"
  on public.campaign_tracker_history for insert to authenticated with check (true);

-- Trigger: log every status change on campaign_tracker_items.
-- auth.uid() is available in trigger context via the PostgREST session JWT.
-- Triggers bypass RLS, so the INSERT always succeeds regardless of the
-- authenticated user; the changed_by value is still captured correctly.
create or replace function public.log_tracker_status_change()
returns trigger
language plpgsql
security definer
as $$
begin
  if old.status <> new.status then
    insert into public.campaign_tracker_history
      (campaign_id, tracker_item_id, nameplate_id, language_id,
       old_status, new_status, changed_by)
    values
      (new.campaign_id, new.id, new.nameplate_id, new.language_id,
       old.status, new.status, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists log_tracker_status_change_trigger on public.campaign_tracker_items;
create trigger log_tracker_status_change_trigger
  after update on public.campaign_tracker_items
  for each row
  execute procedure public.log_tracker_status_change();

-- ===========================================================================
-- Campaign Type Management (Structure Builder V2 prerequisite)
--
-- campaign_types        — first-class campaign type objects (created via Campaign Builder)
-- campaign_type_regions — region/sub-region hierarchy per type
-- campaign_type_region_languages — default language selections per region
--
-- These tables are safe to add to an existing database; all statements are
-- idempotent.
-- ===========================================================================

create table if not exists public.campaign_types (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_type_regions (
  id                 uuid primary key default gen_random_uuid(),
  campaign_type_id   uuid not null references public.campaign_types (id) on delete cascade,
  region_name        text not null,
  parent_region_name text,           -- null = top-level (no parent group)
  sort_order         int  not null default 0,
  created_at         timestamptz not null default now(),
  unique (campaign_type_id, region_name)
);

create table if not exists public.campaign_type_region_languages (
  id                       uuid primary key default gen_random_uuid(),
  campaign_type_region_id  uuid not null references public.campaign_type_regions (id) on delete cascade,
  language_id              uuid not null references public.languages (id),
  created_at               timestamptz not null default now(),
  unique (campaign_type_region_id, language_id)
);

-- Default nameplate assignments per (region, tactic) in a campaign type template.
-- Stored separately from per-campaign structures so the template can be updated
-- without affecting campaigns that have already been generated.
create table if not exists public.campaign_type_region_tactic_nameplates (
  id                       uuid primary key default gen_random_uuid(),
  campaign_type_region_id  uuid not null references public.campaign_type_regions (id) on delete cascade,
  tactic_id                uuid not null references public.tactics (id),
  nameplate_id             uuid not null references public.nameplates (id),
  created_at               timestamptz not null default now(),
  unique (campaign_type_region_id, tactic_id, nameplate_id)
);

-- Default language assignments per (region, tactic, variant) in a campaign type template.
-- Replaces the legacy region-wide `campaign_type_region_languages` model; legacy rows
-- are still read for backward compatibility until a template is saved again.
create table if not exists public.campaign_type_region_tactic_languages (
  id                       uuid primary key default gen_random_uuid(),
  campaign_type_region_id  uuid not null references public.campaign_type_regions (id) on delete cascade,
  tactic_id                uuid not null references public.tactics (id),
  variant                  text not null default 'Regular',
  language_id              uuid not null references public.languages (id),
  created_at               timestamptz not null default now()
);

create unique index if not exists uq_ctrtl_variant
  on public.campaign_type_region_tactic_languages
  (campaign_type_region_id, tactic_id, variant, language_id);

-- RLS
alter table public.campaign_types enable row level security;
alter table public.campaign_type_regions enable row level security;
alter table public.campaign_type_region_languages enable row level security;
alter table public.campaign_type_region_tactic_nameplates enable row level security;
alter table public.campaign_type_region_tactic_languages enable row level security;

drop policy if exists "Authenticated can read campaign_types" on public.campaign_types;
create policy "Authenticated can read campaign_types"
  on public.campaign_types for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_types" on public.campaign_types;
create policy "Admins can manage campaign_types"
  on public.campaign_types for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_type_regions" on public.campaign_type_regions;
create policy "Authenticated can read campaign_type_regions"
  on public.campaign_type_regions for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_regions" on public.campaign_type_regions;
create policy "Admins can manage campaign_type_regions"
  on public.campaign_type_regions for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_type_region_languages" on public.campaign_type_region_languages;
create policy "Authenticated can read campaign_type_region_languages"
  on public.campaign_type_region_languages for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_region_languages" on public.campaign_type_region_languages;
create policy "Admins can manage campaign_type_region_languages"
  on public.campaign_type_region_languages for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_type_region_tactic_nameplates" on public.campaign_type_region_tactic_nameplates;
create policy "Authenticated can read campaign_type_region_tactic_nameplates"
  on public.campaign_type_region_tactic_nameplates for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_region_tactic_nameplates" on public.campaign_type_region_tactic_nameplates;
create policy "Admins can manage campaign_type_region_tactic_nameplates"
  on public.campaign_type_region_tactic_nameplates for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

drop policy if exists "Authenticated can read campaign_type_region_tactic_languages" on public.campaign_type_region_tactic_languages;
create policy "Authenticated can read campaign_type_region_tactic_languages"
  on public.campaign_type_region_tactic_languages for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_region_tactic_languages" on public.campaign_type_region_tactic_languages;
create policy "Admins can manage campaign_type_region_tactic_languages"
  on public.campaign_type_region_tactic_languages for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- Campaign types are created by admins in Campaign Builder (not auto-seeded).
-- Pacing views (pacing_views) are separate and seeded below in the Pacing Module section.

-- ===========================================================================
-- Structure Builder V2 — Schema Additions
--
-- Run these statements manually in the Supabase SQL Editor to enable the
-- V2 builder. They are additive and safe to run on a live database.
-- ===========================================================================

-- Add category and audience columns to nameplates.
-- Both are nullable so existing rows remain valid.

alter table public.nameplates
  add column if not exists category text,
  add column if not exists audience text;

-- ===========================================================================
-- Social Workflow — approval_pending status
--
-- Supported status values (enforced by CHECK — see migration
-- 20260726091600_tracker_status_check.sql):
--   pending           initial state for all items
--   approval_pending  intermediate state for Social tactic items only
--   live              final completed state
--
-- Progress formula: live / total  (approval_pending is NOT counted as done)
-- History trigger logs every transition automatically.
--
alter table public.campaign_tracker_items
  drop constraint if exists campaign_tracker_items_status_check;
alter table public.campaign_tracker_items
  add constraint campaign_tracker_items_status_check
  check (status in ('pending', 'approval_pending', 'live'));
-- ===========================================================================

-- ===========================================================================
-- Phase V2 – Variant Support (additive, idempotent, safe to re-run)
--
-- Introduces a "variant" dimension to campaign structures and their templates.
-- Every existing row implicitly becomes variant = 'Regular', preserving all
-- existing campaign data and tracker items without any migration.
--
-- Run manually in the Supabase SQL editor.
-- ===========================================================================

-- 1. Add variant column to campaign_structures (default 'Regular' covers all existing rows).
alter table public.campaign_structures
  add column if not exists variant text not null default 'Regular';

-- 2. Drop the old unique constraint and replace with the variant-aware one.
--    The old constraint name was set at table creation; drop it idempotently.
alter table public.campaign_structures
  drop constraint if exists uq_campaign_structure;

alter table public.campaign_structures
  drop constraint if exists campaign_structures_campaign_id_tactic_id_region_name_key;

-- Drop the obsolete 3-column unique index (ignores variant).
drop index if exists public.uniq_campaign_structures_tactic_region;

-- Create the new four-column unique index (used by upsert onConflict).
create unique index if not exists uq_campaign_structure_variant
  on public.campaign_structures (campaign_id, tactic_id, region_name, variant);

-- 3. Add variant column to campaign_type_region_tactic_nameplates.
alter table public.campaign_type_region_tactic_nameplates
  add column if not exists variant text not null default 'Regular';

-- 4. Drop the old unique constraint on (region, tactic, nameplate) and replace
--    with (region, tactic, variant, nameplate).
alter table public.campaign_type_region_tactic_nameplates
  drop constraint if exists uq_campaign_type_region_tactic_nameplate;

alter table public.campaign_type_region_tactic_nameplates
  drop constraint if exists campaign_type_region_tactic_nameplates_campaign_type_region_id_key;

create unique index if not exists uq_ctrtn_variant
  on public.campaign_type_region_tactic_nameplates
  (campaign_type_region_id, tactic_id, variant, nameplate_id);

-- ===========================================================================
-- Admin campaign delete policies (additive, idempotent — run manually)
--
-- Allows admins to hard-delete campaigns and all generated child rows from
-- the Campaign Builder page. Apply in the Supabase SQL editor.
-- ===========================================================================

drop policy if exists "Admins can delete campaigns" on public.campaigns;
create policy "Admins can delete campaigns"
  on public.campaigns for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete campaign_structures" on public.campaign_structures;
create policy "Admins can delete campaign_structures"
  on public.campaign_structures for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete campaign_structure_languages" on public.campaign_structure_languages;
create policy "Admins can delete campaign_structure_languages"
  on public.campaign_structure_languages for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Admins can delete campaign_structure_nameplates"
  on public.campaign_structure_nameplates for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete campaign_tracker_items" on public.campaign_tracker_items;
create policy "Admins can delete campaign_tracker_items"
  on public.campaign_tracker_items for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Admins can delete campaign_tracker_history" on public.campaign_tracker_history;
create policy "Admins can delete campaign_tracker_history"
  on public.campaign_tracker_history for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- ===========================================================================
-- Admin cascade delete function (additive, idempotent — run manually)
--
-- Deletes a campaign and all generated child rows in one transaction.
-- SECURITY DEFINER bypasses per-table DELETE RLS while still requiring admin.
-- ===========================================================================

create or replace function public.delete_campaign_cascade(p_campaign_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Admin access is required.';
  end if;

  if not exists (select 1 from public.campaigns where id = p_campaign_id) then
    raise exception 'Campaign not found.';
  end if;

  delete from public.campaign_tracker_history where campaign_id = p_campaign_id;
  delete from public.campaign_tracker_items where campaign_id = p_campaign_id;

  delete from public.campaign_structure_languages
  where campaign_structure_id in (
    select id from public.campaign_structures where campaign_id = p_campaign_id
  );

  delete from public.campaign_structure_nameplates
  where campaign_structure_id in (
    select id from public.campaign_structures where campaign_id = p_campaign_id
  );

  delete from public.campaign_structures where campaign_id = p_campaign_id;
  delete from public.campaigns where id = p_campaign_id;
end;
$$;

revoke all on function public.delete_campaign_cascade(uuid) from public;
grant execute on function public.delete_campaign_cascade(uuid) to authenticated;

-- ===========================================================================
-- Admin nameplate delete (additive, idempotent — run manually)
-- ===========================================================================

drop policy if exists "Admins can delete nameplates" on public.nameplates;
create policy "Admins can delete nameplates"
  on public.nameplates for delete to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

create or replace function public.delete_nameplate_cascade(p_nameplate_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) then
    raise exception 'Admin access is required.';
  end if;

  if not exists (select 1 from public.nameplates where id = p_nameplate_id) then
    raise exception 'Nameplate not found.';
  end if;

  delete from public.campaign_tracker_history where nameplate_id = p_nameplate_id;
  delete from public.campaign_tracker_items where nameplate_id = p_nameplate_id;
  delete from public.campaign_structure_nameplates where nameplate_id = p_nameplate_id;
  delete from public.campaign_type_region_tactic_nameplates where nameplate_id = p_nameplate_id;
  delete from public.nameplates where id = p_nameplate_id;
end;
$$;

revoke all on function public.delete_nameplate_cascade(uuid) from public;
grant execute on function public.delete_nameplate_cascade(uuid) to authenticated;

-- ===========================================================================
-- Tactic-specific template languages (additive, idempotent — run manually)
--
-- Adds per-(region, tactic, variant) language defaults. Legacy rows in
-- `campaign_type_region_languages` remain readable until templates are saved.
-- ===========================================================================

create table if not exists public.campaign_type_region_tactic_languages (
  id                       uuid primary key default gen_random_uuid(),
  campaign_type_region_id  uuid not null references public.campaign_type_regions (id) on delete cascade,
  tactic_id                uuid not null references public.tactics (id),
  variant                  text not null default 'Regular',
  language_id              uuid not null references public.languages (id),
  created_at               timestamptz not null default now()
);

create unique index if not exists uq_ctrtl_variant
  on public.campaign_type_region_tactic_languages
  (campaign_type_region_id, tactic_id, variant, language_id);

alter table public.campaign_type_region_tactic_languages enable row level security;

drop policy if exists "Authenticated can read campaign_type_region_tactic_languages" on public.campaign_type_region_tactic_languages;
create policy "Authenticated can read campaign_type_region_tactic_languages"
  on public.campaign_type_region_tactic_languages for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_type_region_tactic_languages" on public.campaign_type_region_tactic_languages;
create policy "Admins can manage campaign_type_region_tactic_languages"
  on public.campaign_type_region_tactic_languages for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- ===========================================================================
-- Go Live Date (Work Tracker — additive, idempotent — run manually)
--
-- Stores the calendar date an item went live. Set automatically when status
-- becomes 'live'; editable from Live cards only. Cleared when leaving live.
-- ===========================================================================

alter table public.campaign_tracker_items
  add column if not exists go_live_date date;

-- Backfill existing live rows from the earliest live history event (Eastern).
update public.campaign_tracker_items cti
set go_live_date = sub.day
from (
  select distinct on (h.tracker_item_id)
    h.tracker_item_id,
    (h.created_at at time zone 'America/Toronto')::date as day
  from public.campaign_tracker_history h
  where h.new_status = 'live'
  order by h.tracker_item_id, h.created_at asc
) sub
where cti.id = sub.tracker_item_id
  and cti.status = 'live'
  and cti.go_live_date is null;

-- ===========================================================================
-- Pacing Module (Phase 1 — ITTT)
--
-- Google Sheets → sync → campaign rows → region rollups → Pacing UI.
-- Run manually in Supabase SQL Editor.
-- ===========================================================================

-- 1. pacing_views — landing page tabs (ITTT July, future Newcomer, …)
create table if not exists public.pacing_views (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  label         text not null,
  campaign_type text not null,
  active        boolean not null default true,
  -- UI visibility (Dashboard + Campaign Pacing). Sync ignores this column.
  show_pacing   boolean not null default true,
  created_at    timestamptz not null default now()
);

alter table public.pacing_views
  add column if not exists show_pacing boolean not null default true;

alter table public.pacing_views enable row level security;

drop policy if exists "Authenticated can read pacing_views" on public.pacing_views;
create policy "Authenticated can read pacing_views"
  on public.pacing_views for select to authenticated using (true);

drop policy if exists "Admins can manage pacing_views" on public.pacing_views;
create policy "Admins can manage pacing_views"
  on public.pacing_views for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));

-- 2. pacing_campaign_rows — one row per Google Sheet campaign row (raw + parsed)
create table if not exists public.pacing_campaign_rows (
  id                 uuid primary key default gen_random_uuid(),
  pacing_view_id     uuid not null references public.pacing_views (id) on delete cascade,
  tactic_id          uuid not null references public.tactics (id),
  external_row_key   text not null unique,
  campaign_name_raw  text not null,
  campaign_type      text not null,
  region_code        text not null,
  budget             numeric(14, 2) not null default 0,
  amount_spent       numeric(14, 2) not null default 0,
  flight_start       date,
  flight_end         date,
  pacing_pct         numeric(8, 2),
  pacing_status      text not null default 'on',
  is_active          boolean not null default true,
  is_live            boolean not null default true,
  last_synced_at     timestamptz not null default now(),
  raw_payload        jsonb,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists idx_pacing_campaign_rows_view_tactic
  on public.pacing_campaign_rows (pacing_view_id, tactic_id)
  where is_active = true;

create index if not exists idx_pacing_campaign_rows_view_region
  on public.pacing_campaign_rows (pacing_view_id, tactic_id, region_code)
  where is_active = true;

alter table public.pacing_campaign_rows enable row level security;

drop policy if exists "Authenticated can read pacing_campaign_rows" on public.pacing_campaign_rows;
create policy "Authenticated can read pacing_campaign_rows"
  on public.pacing_campaign_rows for select to authenticated using (true);

drop policy if exists "Admins can manage pacing_campaign_rows" on public.pacing_campaign_rows;
drop policy if exists "Authenticated can manage pacing_campaign_rows" on public.pacing_campaign_rows;
create policy "Authenticated can manage pacing_campaign_rows"
  on public.pacing_campaign_rows for all to authenticated
  using (true) with check (true);

-- 3. pacing_region_rollups — precomputed per (view, tactic, region)
create table if not exists public.pacing_region_rollups (
  id              uuid primary key default gen_random_uuid(),
  pacing_view_id  uuid not null references public.pacing_views (id) on delete cascade,
  tactic_id       uuid not null references public.tactics (id),
  region_code     text not null,
  sort_order      int not null default 0,
  campaign_count  int not null default 0,
  total_budget    numeric(14, 2) not null default 0,
  total_spent     numeric(14, 2) not null default 0,
  total_expected  numeric(14, 2) not null default 0,
  pacing_pct      numeric(8, 2),
  under_count     int not null default 0,
  on_count        int not null default 0,
  over_count      int not null default 0,
  computed_at     timestamptz not null default now(),
  unique (pacing_view_id, tactic_id, region_code)
);

alter table public.pacing_region_rollups enable row level security;

drop policy if exists "Authenticated can read pacing_region_rollups" on public.pacing_region_rollups;
create policy "Authenticated can read pacing_region_rollups"
  on public.pacing_region_rollups for select to authenticated using (true);

drop policy if exists "Admins can manage pacing_region_rollups" on public.pacing_region_rollups;
drop policy if exists "Authenticated can manage pacing_region_rollups" on public.pacing_region_rollups;
create policy "Authenticated can manage pacing_region_rollups"
  on public.pacing_region_rollups for all to authenticated
  using (true) with check (true);

-- 4. pacing_sync_runs — audit log
create table if not exists public.pacing_sync_runs (
  id                uuid primary key default gen_random_uuid(),
  pacing_view_id    uuid references public.pacing_views (id) on delete set null,
  status            text not null default 'running',
  rows_upserted     int not null default 0,
  rows_deactivated  int not null default 0,
  warnings          jsonb,
  error_message     text,
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  triggered_by      uuid references public.profiles (id) on delete set null
);

create index if not exists idx_pacing_sync_runs_status_started
  on public.pacing_sync_runs (status, started_at desc);

alter table public.pacing_sync_runs enable row level security;

drop policy if exists "Authenticated can read pacing_sync_runs" on public.pacing_sync_runs;
create policy "Authenticated can read pacing_sync_runs"
  on public.pacing_sync_runs for select to authenticated using (true);

drop policy if exists "Admins can manage pacing_sync_runs" on public.pacing_sync_runs;
drop policy if exists "Authenticated can manage pacing_sync_runs" on public.pacing_sync_runs;
create policy "Authenticated can manage pacing_sync_runs"
  on public.pacing_sync_runs for all to authenticated
  using (true) with check (true);

-- 5. pacing_view_rollups — one-row-per-view campaign-type summary.
-- Computed during sync; the Dashboard reads this table only and never
-- recalculates budget, spend, or pace-status counts itself.
create table if not exists public.pacing_view_rollups (
  id                  uuid primary key default gen_random_uuid(),
  pacing_view_id      uuid not null unique references public.pacing_views (id) on delete cascade,
  total_budget        numeric(14, 2) not null default 0,
  amount_spent        numeric(14, 2) not null default 0,
  campaign_spend_pct  numeric(8, 2),
  campaign_count      int not null default 0,
  under_count         int not null default 0,
  on_count            int not null default 0,
  over_count          int not null default 0,
  last_sync_at        timestamptz,
  computed_at         timestamptz not null default now()
);

alter table public.pacing_view_rollups enable row level security;

drop policy if exists "Authenticated can read pacing_view_rollups" on public.pacing_view_rollups;
create policy "Authenticated can read pacing_view_rollups"
  on public.pacing_view_rollups for select to authenticated using (true);

drop policy if exists "Admins can manage pacing_view_rollups" on public.pacing_view_rollups;
drop policy if exists "Authenticated can manage pacing_view_rollups" on public.pacing_view_rollups;
create policy "Authenticated can manage pacing_view_rollups"
  on public.pacing_view_rollups for all to authenticated
  using (true) with check (true);

-- Seed: pacing views — one per campaign type, all backed by the same
-- Google Sheet. Campaign type is detected once during sync (see
-- lib/pacing/campaign-type.ts) and matched against `campaign_type` below.
insert into public.pacing_views (slug, label, campaign_type)
values
  ('ittt-july', 'ITTT July', 'ITTT'),
  ('newcomer-july', 'Newcomer July', 'Newcomer'),
  ('partservice', 'P&S', 'P&S')
on conflict (slug) do nothing;

-- ===========================================================================
-- Stabilization Sprint 1 — RLS Hardening (additive, idempotent — run manually)
--
-- Upgrades permissive write policies on core tables to admin-only, applying
-- the principle of least privilege that the newer tables (campaign_types,
-- pacing_*) already follow correctly.
--
-- Key changes:
--   • campaigns INSERT        → admin only (was: any authenticated)
--   • languages INSERT/UPDATE → admin only
--   • nameplates INSERT/UPDATE → admin only
--   • campaign_structures INSERT/UPDATE → admin only
--   • campaign_structure_languages INSERT/UPDATE → admin only
--   • campaign_structure_nameplates INSERT/UPDATE → admin only
--   • campaign_tracker_items INSERT → admin only
--     (UPDATE remains authenticated — team members drag items between columns)
--   • campaign_tracker_history INSERT policy DROPPED
--     (the log_tracker_status_change trigger bypasses RLS and writes history
--      automatically; no app-layer INSERT is needed or allowed)
--
-- All server actions that write to these tables already gate on requireAdmin(),
-- so admin users continue to work normally. The RLS change adds a second layer
-- of enforcement that blocks direct DB writes from non-admin sessions.
-- ===========================================================================

-- campaigns: admin-only INSERT
drop policy if exists "Authenticated can create campaigns" on public.campaigns;
drop policy if exists "Admins can create campaigns" on public.campaigns;
create policy "Admins can create campaigns"
  on public.campaigns for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- languages: admin-only INSERT/UPDATE
drop policy if exists "Authenticated can create languages" on public.languages;
drop policy if exists "Admins can create languages" on public.languages;
create policy "Admins can create languages"
  on public.languages for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Authenticated can update languages" on public.languages;
drop policy if exists "Admins can update languages" on public.languages;
create policy "Admins can update languages"
  on public.languages for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- nameplates: admin-only INSERT/UPDATE
drop policy if exists "Authenticated can create nameplates" on public.nameplates;
drop policy if exists "Admins can create nameplates" on public.nameplates;
create policy "Admins can create nameplates"
  on public.nameplates for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Authenticated can update nameplates" on public.nameplates;
drop policy if exists "Admins can update nameplates" on public.nameplates;
create policy "Admins can update nameplates"
  on public.nameplates for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- campaign_structures: admin-only INSERT/UPDATE
drop policy if exists "Authenticated can create campaign_structures" on public.campaign_structures;
drop policy if exists "Admins can create campaign_structures" on public.campaign_structures;
create policy "Admins can create campaign_structures"
  on public.campaign_structures for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Authenticated can update campaign_structures" on public.campaign_structures;
drop policy if exists "Admins can update campaign_structures" on public.campaign_structures;
create policy "Admins can update campaign_structures"
  on public.campaign_structures for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- campaign_structure_languages: admin-only INSERT/UPDATE
drop policy if exists "Authenticated can create campaign_structure_languages" on public.campaign_structure_languages;
drop policy if exists "Admins can create campaign_structure_languages" on public.campaign_structure_languages;
create policy "Admins can create campaign_structure_languages"
  on public.campaign_structure_languages for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Authenticated can update campaign_structure_languages" on public.campaign_structure_languages;
drop policy if exists "Admins can update campaign_structure_languages" on public.campaign_structure_languages;
create policy "Admins can update campaign_structure_languages"
  on public.campaign_structure_languages for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- campaign_structure_nameplates: admin-only INSERT/UPDATE
drop policy if exists "Authenticated can create campaign_structure_nameplates" on public.campaign_structure_nameplates;
drop policy if exists "Admins can create campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Admins can create campaign_structure_nameplates"
  on public.campaign_structure_nameplates for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

drop policy if exists "Authenticated can update campaign_structure_nameplates" on public.campaign_structure_nameplates;
drop policy if exists "Admins can update campaign_structure_nameplates" on public.campaign_structure_nameplates;
create policy "Admins can update campaign_structure_nameplates"
  on public.campaign_structure_nameplates for update to authenticated
  using (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  )
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- campaign_tracker_items: admin-only INSERT
-- UPDATE remains authenticated so team members can drag items between columns.
drop policy if exists "Authenticated can create campaign_tracker_items" on public.campaign_tracker_items;
drop policy if exists "Admins can create campaign_tracker_items" on public.campaign_tracker_items;
create policy "Admins can create campaign_tracker_items"
  on public.campaign_tracker_items for insert to authenticated
  with check (
    exists (
      select 1 from public.profiles
      where profiles.id = auth.uid() and profiles.role = 'admin'
    )
  );

-- campaign_tracker_history: DROP the INSERT policy entirely.
-- The log_tracker_status_change trigger runs SECURITY DEFINER / bypasses RLS
-- and inserts history rows automatically on every status change. No direct
-- INSERT from app code is needed or permitted.
drop policy if exists "Authenticated can create campaign_tracker_history" on public.campaign_tracker_history;

-- =============================================================================
-- PERFORMANCE INDEXES (2026-07-22)
-- Safe, additive indexes for Dashboard / Tracker / Timeline hot paths.
-- =============================================================================

-- Dashboard trend + Timeline live-event lookups by campaign + status + time
create index if not exists idx_tracker_history_campaign_live_created
  on public.campaign_tracker_history (campaign_id, created_at)
  where new_status = 'live';

-- Tracker / Dashboard: items by structure (primary join key)
create index if not exists idx_tracker_items_structure_id
  on public.campaign_tracker_items (campaign_structure_id);

-- Sidebar + Dashboard: latest campaign per type / active campaigns by type
create index if not exists idx_campaigns_type_created_at
  on public.campaigns (campaign_type, created_at desc);

create index if not exists idx_campaigns_status_type
  on public.campaigns (status, campaign_type);

-- Structures scoped to a campaign (Builder / Tracker / Dashboard)
create index if not exists idx_campaign_structures_campaign_id
  on public.campaign_structures (campaign_id);

-- =============================================================================
-- CAMPAIGN STATUS -> GOOGLE SHEETS SYNC (2026-08-31)
-- Per-campaign spreadsheet mapping + sync state. Additive + idempotent.
-- The Google Sheet is a client-facing OUTPUT; Tracker stays the source of
-- truth. See migration 20260831120000_campaign_status_sheets.sql.
-- =============================================================================

create table if not exists public.campaign_status_sheets (
  id                  uuid primary key default gen_random_uuid(),
  campaign_id         uuid not null unique
                        references public.campaigns (id) on delete cascade,
  spreadsheet_id      text not null,
  spreadsheet_url     text,
  structure_signature text,
  last_synced_at      timestamptz,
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

drop trigger if exists set_campaign_status_sheets_updated_at
  on public.campaign_status_sheets;
create trigger set_campaign_status_sheets_updated_at
  before update on public.campaign_status_sheets
  for each row execute function public.set_updated_at();

alter table public.campaign_status_sheets enable row level security;

drop policy if exists "Authenticated can read campaign_status_sheets"
  on public.campaign_status_sheets;
create policy "Authenticated can read campaign_status_sheets"
  on public.campaign_status_sheets for select to authenticated using (true);

drop policy if exists "Admins can manage campaign_status_sheets"
  on public.campaign_status_sheets;
drop policy if exists "Authenticated can manage campaign_status_sheets"
  on public.campaign_status_sheets;
create policy "Authenticated can manage campaign_status_sheets"
  on public.campaign_status_sheets for all to authenticated
  using (true) with check (true);

-- ===========================================================================
-- Nameplate Groups (organizational/filtering layer — additive)
--
-- Nameplates remain the operational entity. Groups only control which
-- nameplates Campaign Builder presents for a campaign type.
-- ===========================================================================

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

create index if not exists nameplate_group_members_nameplate_id_idx
  on public.nameplate_group_members (nameplate_id);

create table if not exists public.campaign_type_nameplate_groups (
  campaign_type_id  uuid not null references public.campaign_types (id) on delete cascade,
  group_id          uuid not null references public.nameplate_groups (id) on delete cascade,
  sort_order        int not null default 0,
  created_at        timestamptz not null default now(),
  primary key (campaign_type_id, group_id)
);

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

-- ===========================================================================
-- Campaign reporting streams (Timeline festive/cultural classification)
-- ===========================================================================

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

-- ===========================================================================
-- Timeline Tactic Summary persistence (Regular + Festive)
-- ===========================================================================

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

-- ===========================================================================
-- Timeline manual tactics + saved section order
-- ===========================================================================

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

