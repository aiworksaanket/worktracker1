# ADR 0005 – Variant Architecture

**Date**: 2026-06  
**Status**: Accepted

---

## Context

The Social tactic has 4 creative sub-types: Regular, Animated, Video, and Carousel. Each sub-type has a distinct set of nameplates.

Before V2, there was no way to represent this in the system. All tactics had exactly one set of nameplates per region. Social would need to track 4 independent sets.

Additionally, the system needed to "infer" whether a tactic was active for a campaign type based on whether nameplates had been assigned — rather than requiring an explicit enable/disable toggle.

---

## Decision

Introduce a `variant` column (TEXT, DEFAULT `'Regular'`) to:
- `campaign_structures` — uniqueness now scoped to `(campaign_id, tactic_id, region_name, variant)`
- `campaign_type_region_tactic_nameplates` — uniqueness now scoped to `(campaign_type_region_id, tactic_id, variant, nameplate_id)`

Define variants in `lib/variants.ts`:
- `DEFAULT_VARIANT = "Regular"` — used by all non-Social tactics
- `SOCIAL_VARIANTS = ["Regular", "Animated", "Video", "Carousel"]`
- `variantKey(tacticId, variant)` → composite string `"tacticId::variant"` for use as Map keys

---

## Key Technical Choices

### Column DEFAULT for Backward Compatibility

All existing rows automatically receive `variant = 'Regular'` via the column DEFAULT. No migration script is needed.

**Rationale**: Zero-downtime backward compatibility. Old data works without changes.

### Composite Map Key in UI

The UI's `Map<string, Set<string>>` now uses `"tacticId::variant"` as the key instead of just `tacticId`.

`parseVariantKey()` splits a composite key back into `{ tacticId, variant }`.

**Rationale**: Clean separation between different variants of the same tactic in internal state.

### Non-Social Tactics Unchanged

Non-Social tactics always use `variant = 'Regular'`. No UI changes for them. No additional logic needed.

**Rationale**: Maximum backward compatibility. The variant system is invisible for Display, Demand Gen, YouTube, 3P Tags.

### Tactic Enablement = Nameplate Presence

A tactic is considered "enabled" if ≥1 nameplate exists in any `(region, variant)` combination. No explicit flag.

**Rationale**: The template IS the configuration. If you've assigned nameplates, you want the tactic. If you haven't, you don't.

### Tracker: Union All Variants Under One Tab

In `TrackerWorkspace`, Social variants are all shown under a single "Social" tab. The filtered items are the union of all Social variant structures for the selected region.

**Rationale**: The team views "Social" as one tactic, not 4. The variant distinction is mainly for the creative team during setup.

### Dashboard and Timeline: No Change

Neither Dashboard nor Timeline are aware of variants. They aggregate at the tactic level.

**Rationale**: The reporting layer doesn't need to distinguish Social Regular from Social Animated. Progress is progress.

---

## Alternatives Considered

| Alternative | Reason Not Chosen |
|---|---|
| Separate tactic rows per variant in `tactics` table | Pollutes the global tactic library; affects all pages |
| Explicit variant enable/disable flags | More complexity; nameplate presence is the right signal |
| Separate tables for variant-aware structures | Over-engineering; column addition is simpler |
| Only Social uses variants (hard-coded) | System supports future extension — `variantsForTactic()` is extensible |

---

## Consequences

- `campaign_structures` now has a 4-part unique key instead of 3-part
- Page loaders in campaign-builder and campaign-types must build composite Map keys
- `generateCampaignStructures()` must include `variant` in the upsert conflict key
- `saveCampaignTypeTemplate()` must scope its delete by `(region, tactic, variant)`
- The in-code fallback templates (`lib/campaign-templates.ts`) do not define variant-specific defaults — they return an empty `defaultNameplateIdsByTactic`
- Social tactic in `CampaignTypeBuilder` requires additional UI (variant sub-tabs)

---

## Future Considerations

- If other tactics need variants in the future, add them to `lib/variants.ts` → `variantsForTactic()`
- No schema change required for new variants — the `variant` column is open text
- Timeline may eventually need to report Social variants separately if requested by the client
