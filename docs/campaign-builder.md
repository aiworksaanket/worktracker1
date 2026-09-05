# Campaign Builder

Configure campaign types and generate per-campaign structures + tracker items.

**Routes:**

- `/campaign-builder` — campaign list by type  
- `/campaign-builder/[campaignId]` — campaign workspace (Regular by default; Festive / Cultural is a separate section on the same URL)  
- `/campaign-types/[id]` — type-focused template editor  
- `/campaign-builder/nameplates` — global nameplates + nameplate groups  

---

## Concepts

| Concept | Meaning |
|---|---|
| Campaign Type | Reusable template (regions, defaults) |
| Campaign | One flight/instance of a type |
| Structure | region + tactic + variant for a campaign |
| Generate | Sync DB structures + tracker items to the builder config |
| Nameplate | Operational entity used in structure / tracker / status / timeline |
| Nameplate Group | Organizational/filtering layer for Builder selection only |

---

## Nameplate Groups

Groups do **not** become a structure level. Tracker, Campaign Status, Timeline, and Pacing keep using `nameplate_id`.

- Many-to-many: one nameplate can sit in several groups; one group can be linked to several campaign types.
- Existing nameplates are not auto-assigned. Zero memberships ⇒ **Unassigned** (Nameplates page always; Builder only when the type has no linked groups).
- Campaign Type editor: choose which groups that type offers. Empty selection ⇒ Builder still shows **all library groups** as collapsible lists (plus Unassigned), so nameplates stay selectable. Dual-list chips remain only if the library has **no groups at all**.
- When groups **are** linked to the type: Builder shows only those groups. Unassigned is hidden. Already-selected nameplates stay visible in **Currently selected** even if later removed from a group.
- A nameplate in more than one visible group is still **one** selected ID — checkboxes stay in sync; the structure never stores the group.
- Changing group membership or type links does **not** mutate existing campaigns. Generate still writes the same `nameplateIds`. Groups are never a structure/Tracker level.
- Deleting a group removes memberships and type links; nameplates remain.

Admin actions: `app/(protected)/campaign-builder/nameplates/actions.ts`, `setCampaignTypeNameplateGroups` in campaign-types actions. Helpers: `lib/nameplate-groups.ts`.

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

## Festive / Cultural Ads

Campaign workspace only — not Settings, not the type template editor.

The campaign workspace has two sections on the same route (`/campaign-builder/[campaignId]`):

- **Regular** (default) — existing campaign structure Builder. Festive configuration is not shown here.
- **Festive / Cultural** — reporting configuration only (enable, name, languages, optional region/tactic/nameplate scope).

Switch with the Regular | Festive / Cultural filter buttons. No nested `/regular` or `/festive` routes.

- Enable + **name** (required when on) + **at least one language**.
- Regions, tactics, and nameplates are optional filters (empty = all).
- Saved with `saveCampaignReportingStream` (`requireAdmin`). Does not write Tracker or structures.
- Generate / Update Structure does not reset this configuration.
- Timeline uses this as a reporting-stream filter only. The name is whatever the user types.

See [timeline.md](./TIMELINE.md).

---

## Related code

| Piece | Location |
|---|---|
| Builder UI | `components/campaign-type-builder.tsx` |
| Grouped nameplate picker | `components/builder-nameplate-picker.tsx` |
| Nameplates + groups UI | `components/nameplates-manager.tsx` |
| Group actions | `app/(protected)/campaign-builder/nameplates/actions.ts` |
| Type ↔ group links | `setCampaignTypeNameplateGroups` in `campaign-types/actions.ts` |
| Group helpers | `lib/nameplate-groups.ts` |
| Festive / Cultural section | `components/builder-festive-ads-section.tsx` (dedicated workspace section; Regular | Festive / Cultural filters) |
| Reporting stream helpers | `lib/campaign-reporting-streams.ts` |
| Actions | `app/(protected)/campaigns/actions.ts`, `campaign-types/actions.ts` |
| Sync helper | `lib/sync-campaign-structure.ts` |
| Prune helper | `lib/region-structure-cleanup.ts` |
