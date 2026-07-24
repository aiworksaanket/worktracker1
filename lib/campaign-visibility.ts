import type { CampaignStatus } from "@/types/database";

/**
 * Dashboard / Overall reporting visibility.
 *
 * A campaign contributes to Dashboard aggregations only when:
 * 1. `campaigns.status === 'active'` (not Inactive/locked, not Archived), AND
 * 2. Its `campaign_types.active` flag is true (when a type row exists)
 *
 * Gate (1) is checked here; gate (2) is applied in
 * `loadDashboardCampaigns()` so Builder type Deactivate and Tracker
 * status Inactive both hide campaigns from Overall Progress.
 *
 * - `active`   → eligible (if type is also active)
 * - `locked`   → "Inactive" on the campaign; excluded; still editable
 * - `archived` → excluded; Tracker read-only
 */

/** Campaign-row status gate for Dashboard visibility. */
export function isCampaignVisibleOnDashboard(
  status: CampaignStatus | string
): boolean {
  return status === "active";
}

/** Tracker remains editable unless the campaign is archived. */
export function isCampaignTrackerReadOnly(
  status: CampaignStatus | string
): boolean {
  return status === "archived";
}

/**
 * Whether a pacing view's campaign_type matches any WorkTracker campaign
 * type (e.g. view "ITTT" matches "ITTT JULY" / "ITTT AUG").
 */
export function pacingViewMatchesActiveTypes(
  viewCampaignType: string,
  activeCampaignTypes: Iterable<string>
): boolean {
  const needle = viewCampaignType.trim().toUpperCase();
  if (!needle) return false;
  for (const raw of activeCampaignTypes) {
    const type = raw.trim().toUpperCase();
    if (!type) continue;
    if (type === needle) return true;
    if (type.startsWith(`${needle} `) || type.startsWith(`${needle}-`)) {
      return true;
    }
  }
  return false;
}

/**
 * Dashboard pacing cards are sheet-backed. Only suppress a view when
 * WorkTracker has campaigns for that type and none are dashboard-visible.
 *
 * Sheet-only types (e.g. P&S with no Builder campaign) always show.
 */
export function shouldShowPacingViewOnDashboard(
  viewCampaignType: string,
  activeCampaignTypes: Iterable<string>,
  knownCampaignTypes: Iterable<string>
): boolean {
  const hasKnownMatch = pacingViewMatchesActiveTypes(
    viewCampaignType,
    knownCampaignTypes
  );
  if (!hasKnownMatch) return true;
  return pacingViewMatchesActiveTypes(viewCampaignType, activeCampaignTypes);
}
