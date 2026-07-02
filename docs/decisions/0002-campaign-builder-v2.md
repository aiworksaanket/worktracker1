# ADR 0002 – Campaign Builder V2

**Date**: 2026  
**Status**: Accepted

---

## Context

The original Campaign Builder required admins to manually configure each campaign structure from scratch. There was no template system — every campaign was built ad hoc.

As campaign types matured (P&S, ITTT, Newcomer), the same regional structures and nameplate assignments were being repeated every campaign. This was repetitive and error-prone.

Additionally, the original builder could not distinguish between different tactics using the same regional structure — all tactics shared one structure definition per region.

---

## Decision

Build a two-tier Campaign Builder V2:

1. **Campaign Type Template**: A reusable template defining regions, languages, and nameplates per tactic/variant — stored in DB tables
2. **Campaign Instance Builder**: Loads the template as a starting point; admin adjusts as needed for this campaign, then clicks Generate

Use a single `CampaignTypeBuilder` React component for both modes, with a `campaign` prop to distinguish them.

---

## Key Technical Choices

### Template Storage in Database (not code)

Templates are stored in `campaign_type_regions` + `campaign_type_region_languages` + `campaign_type_region_tactic_nameplates`.

In-code fallback templates (`lib/campaign-templates.ts`) exist only for P&S (legacy) and will be removed once all types are in the DB.

**Rationale**: DB storage means admins can update templates without code deployments.

### Tactic Enablement by Nameplate Presence

A tactic is enabled if it has ≥1 nameplate configured in any region. There is no explicit enable/disable toggle.

**Rationale**: Simpler mental model. The template IS the tactic configuration. If there are no nameplates, the tactic doesn't apply.

### Additive-Only Generation

`generateCampaignStructures()` never deletes structures or tracker items. It only adds what's missing.

**Rationale**: Prevents accidental data loss. Teams may have started updating statuses before an admin regenerates the structure. Deletion would destroy their work.

---

## Alternatives Considered

| Alternative | Reason Not Chosen |
|---|---|
| One builder per campaign type | Code duplication; hard to maintain |
| Explicit enable/disable tactic toggles | Extra complexity; nameplate presence is a clearer signal |
| DELETE + re-INSERT on generate | Destroys existing tracker progress |
| Separate components for template vs campaign mode | Same UI, different data — single component is cleaner |

---

## Consequences

- The `CampaignTypeBuilder` component is large (~1400 lines) because it handles a complex workflow
- Both template editing and campaign building use the same routes/actions pattern
- Additive generation means "removing" a nameplate from a template doesn't delete existing tracker items
- The in-code fallback must be maintained until P&S is fully migrated to DB

---

## Future Considerations

- Could add a "deactivate structure" flow for explicitly removing tracker items (requires careful UX)
- Template versioning might be needed if templates change frequently
