-- Drop obsolete uniqueness that ignored variant.
-- Safe: does not modify or delete any campaign_structures / child rows.
-- Keeps variant-aware uniqueness: (campaign_id, tactic_id, region_name, variant).

drop index if exists public.uniq_campaign_structures_tactic_region;

-- Ensure the correct unique index exists (idempotent).
create unique index if not exists uq_campaign_structure_variant
  on public.campaign_structures (campaign_id, tactic_id, region_name, variant);
