import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  CampaignReportingStream,
  CampaignReportingStreamLanguage,
  CampaignReportingStreamNameplate,
  CampaignReportingStreamRegion,
  CampaignReportingStreamTactic,
  Database,
} from "@/types/database";
import { DEFAULT_VARIANT, SOCIAL_TACTIC_NAME } from "@/lib/variants";

/** Festive Social reports Animated only — not Story/Reels or other Social variants. */
export const FESTIVE_SOCIAL_VARIANT = "Animated";

/**
 * Timeline reporting-stream config (festive/cultural).
 * Does not change Tracker items or campaign structure.
 */

export type CampaignReportingStreamConfig = {
  id: string | null;
  campaignId: string;
  name: string;
  enabled: boolean;
  sortOrder: number;
  languageIds: string[];
  regionNames: string[];
  tacticIds: string[];
  nameplateIds: string[];
};

export function emptyReportingStreamConfig(
  campaignId: string
): CampaignReportingStreamConfig {
  return {
    id: null,
    campaignId,
    name: "",
    enabled: false,
    sortOrder: 0,
    languageIds: [],
    regionNames: [],
    tacticIds: [],
    nameplateIds: [],
  };
}

/** Enabled festive reporting requires at least one explicit language. */
export function isFestiveReportingActive(
  config: CampaignReportingStreamConfig | null | undefined
): boolean {
  return Boolean(config?.enabled && config.languageIds.length > 0);
}

export function itemMatchesFestiveScope(
  item: { language_id: string; nameplate_id: string },
  structure: {
    region_name: string;
    tactic_id: string;
    variant?: string | null;
    tacticName?: string | null;
  },
  config: CampaignReportingStreamConfig
): boolean {
  if (!isFestiveReportingActive(config)) return false;
  if (!config.languageIds.includes(item.language_id)) return false;
  if (
    config.regionNames.length > 0 &&
    !config.regionNames.includes(structure.region_name)
  ) {
    return false;
  }
  if (
    config.tacticIds.length > 0 &&
    !config.tacticIds.includes(structure.tactic_id)
  ) {
    return false;
  }
  if (
    config.nameplateIds.length > 0 &&
    !config.nameplateIds.includes(item.nameplate_id)
  ) {
    return false;
  }
  if (structure.tacticName === SOCIAL_TACTIC_NAME) {
    const variant = structure.variant?.trim() || DEFAULT_VARIANT;
    if (variant !== FESTIVE_SOCIAL_VARIANT) return false;
  }
  return true;
}

type DbClient = SupabaseClient<Database>;

/** First stream for a campaign (v1 UI). Later rows stay available by sort_order. */
export async function loadCampaignReportingStream(
  supabase: DbClient,
  campaignId: string
): Promise<CampaignReportingStreamConfig> {
  const empty = emptyReportingStreamConfig(campaignId);
  const { data: stream } = await supabase
    .from("campaign_reporting_streams")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle()
    .returns<CampaignReportingStream>();

  if (!stream) return empty;

  const [
    { data: languages },
    { data: regions },
    { data: tactics },
    { data: nameplates },
  ] = await Promise.all([
    supabase
      .from("campaign_reporting_stream_languages")
      .select("*")
      .eq("stream_id", stream.id)
      .returns<CampaignReportingStreamLanguage[]>(),
    supabase
      .from("campaign_reporting_stream_regions")
      .select("*")
      .eq("stream_id", stream.id)
      .returns<CampaignReportingStreamRegion[]>(),
    supabase
      .from("campaign_reporting_stream_tactics")
      .select("*")
      .eq("stream_id", stream.id)
      .returns<CampaignReportingStreamTactic[]>(),
    supabase
      .from("campaign_reporting_stream_nameplates")
      .select("*")
      .eq("stream_id", stream.id)
      .returns<CampaignReportingStreamNameplate[]>(),
  ]);

  return {
    id: stream.id,
    campaignId: stream.campaign_id,
    name: stream.name,
    enabled: stream.enabled,
    sortOrder: stream.sort_order,
    languageIds: (languages ?? []).map((r) => r.language_id),
    regionNames: (regions ?? []).map((r) => r.region_name),
    tacticIds: (tactics ?? []).map((r) => r.tactic_id),
    nameplateIds: (nameplates ?? []).map((r) => r.nameplate_id),
  };
}
