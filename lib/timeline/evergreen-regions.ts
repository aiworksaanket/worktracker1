import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import {
  EVERGREEN_REGION_LABELS_ITTT,
  EVERGREEN_REGION_LABELS_NEWCOMER,
  evergreenRegionLabelsForCampaignType,
} from "@/lib/timeline/evergreen-template";
import type { Database } from "@/types/database";

type DbClient = SupabaseClient<Database>;

const ATL_REGION = "ATL";

/**
 * Evergreen region rows for a campaign type.
 * Primary: `campaign_type_regions` on the matching `campaign_types` row —
 * if ATL is not in the type template, Evergreen omits ATL (e.g. Newcomer).
 * Fallback: static map by `campaigns.campaign_type` when the type row is missing.
 */
export async function resolveEvergreenRegionLabels(
  supabase: DbClient,
  campaignType: string
): Promise<readonly string[]> {
  const { data: typeRow } = await supabase
    .from("campaign_types")
    .select("id")
    .eq("name", campaignType)
    .maybeSingle();

  if (typeRow) {
    const { data: regions } = await supabase
      .from("campaign_type_regions")
      .select("region_name")
      .eq("campaign_type_id", typeRow.id);

    const regionNames = new Set((regions ?? []).map((row) => row.region_name));
    if (!regionNames.has(ATL_REGION)) {
      return EVERGREEN_REGION_LABELS_NEWCOMER;
    }
    return EVERGREEN_REGION_LABELS_ITTT;
  }

  return evergreenRegionLabelsForCampaignType(campaignType);
}
