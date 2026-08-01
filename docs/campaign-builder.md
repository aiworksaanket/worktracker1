# Campaign Builder

Configure campaign types and generate per-campaign structures + tracker items.

**Routes:**

- `/campaign-builder` — campaign list by type  
- `/campaign-builder/[campaignId]` — workspace (template + generate)  
- `/campaign-types/[id]` — type-focused template editor  
- `/campaign-builder/nameplates` — global nameplates  

---

## Concepts

| Concept | Meaning |
|---|---|
| Campaign Type | Reusable template (regions, defaults) |
| Campaign | One flight/instance of a type |
| Structure | region + tactic + variant for a campaign |
| Generate | Sync DB structures + tracker items to the builder config |

---

## Create campaign

`CampaignForm` → Server Action `createCampaign`:

- Validates name, type, dates
- Optional **copy from** another campaign (structures, languages, nameplates, tracker pending items)
- May seed an empty type template from the source type

---

## Generate / update structures

`generateCampaignStructures(campaignId, nodes)` (`requireAdmin`):

1. Reject archived campaigns  
2. Validate each node (region, UUIDs, variants)  
3. Upsert structures on `(campaign_id, tactic_id, region_name, variant)`  
4. Sync languages / nameplates / tracker items  
5. **Prune** structures not in the desired set (destructive — confirm in UI)

Nodes with zero nameplates are skipped (tactic treated as off).

---

## Variants

Social supports multiple variants (`Regular`, `Animated`, `Video`, `Carousel`).  
Other tactics use `Regular` only. See `lib/variants.ts`.

---

## Related code

| Piece | Location |
|---|---|
| Builder UI | `components/campaign-type-builder.tsx`, structure builder v2 |
| Actions | `app/(protected)/campaigns/actions.ts`, `campaign-types/actions.ts` |
| Sync helper | `lib/sync-campaign-structure.ts` |
| Prune helper | `lib/region-structure-cleanup.ts` |
