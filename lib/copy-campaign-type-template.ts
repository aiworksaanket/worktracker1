import type { SupabaseClient } from "@supabase/supabase-js";

import { toUserFacingDbError, type DbErrorLike } from "@/lib/errors/map-db-error";
import { DEFAULT_VARIANT } from "@/lib/variants";
import type { Database } from "@/types/database";

type Client = SupabaseClient<Database>;

function failCopy(
  error: DbErrorLike | null | undefined,
  fallback: string
): { ok: false; error: string } {
  return { ok: false, error: toUserFacingDbError(error, fallback) };
}


export type SeedCampaignTypeTemplateResult =
  | {
      ok: true;
      seeded: boolean;
      sourceType: string;
      destinationType: string;
      regionCount: number;
      tacticLangCount: number;
      tacticNpCount: number;
      legacyLangCount: number;
    }
  | { ok: false; error: string };

/**
 * Seed an empty Campaign Type template from a source campaign's type template.
 *
 * Campaign Copy writes `campaign_structures`, but the Campaign Builder UI reads
 * `campaign_type_regions` (+ tactic languages/nameplates). When the destination
 * type is brand-new, those template tables are empty — so the builder looks blank
 * even though structures were copied. This fills that gap.
 *
 * No-op when the destination type already has regions (does not overwrite).
 */
export async function seedEmptyCampaignTypeTemplateFromSource(
  supabase: Client,
  sourceCampaignId: string,
  destinationTypeName: string
): Promise<SeedCampaignTypeTemplateResult> {
  const destName = destinationTypeName.trim().toUpperCase();
  if (!destName) {
    return { ok: false, error: "Destination campaign type name is required." };
  }

  const { data: sourceCampaign, error: sourceCampaignError } = await supabase
    .from("campaigns")
    .select("id, name, campaign_type")
    .eq("id", sourceCampaignId)
    .maybeSingle();

  if (sourceCampaignError || !sourceCampaign) {
    if (sourceCampaignError) {
      return failCopy(sourceCampaignError, "Source campaign not found."
      );
    }
    return { ok: false, error: "Source campaign not found." };
  }

  // Ensure destination type row exists.
  let { data: destType } = await supabase
    .from("campaign_types")
    .select("id, name")
    .eq("name", destName)
    .maybeSingle();

  if (!destType) {
    const { data: created, error: createError } = await supabase
      .from("campaign_types")
      .insert({ name: destName, active: true })
      .select("id, name")
      .single();

    if (createError || !created) {
      // Concurrent create — retry lookup.
      const { data: retry } = await supabase
        .from("campaign_types")
        .select("id, name")
        .eq("name", destName)
        .maybeSingle();
      if (!retry) {
        return failCopy(createError, "Failed to create campaign type."
        );
      }
      destType = retry;
    } else {
      destType = created;
    }
  }

  const { count: existingRegionCount, error: countError } = await supabase
    .from("campaign_type_regions")
    .select("id", { count: "exact", head: true })
    .eq("campaign_type_id", destType.id);

  if (countError) {
    return failCopy(countError, "Failed to copy campaign type template.");
  }

  if ((existingRegionCount ?? 0) > 0) {
    return {
      ok: true,
      seeded: false,
      sourceType: sourceCampaign.campaign_type,
      destinationType: destName,
      regionCount: existingRegionCount ?? 0,
      tacticLangCount: 0,
      tacticNpCount: 0,
      legacyLangCount: 0,
    };
  }

  const { data: sourceType } = await supabase
    .from("campaign_types")
    .select("id, name")
    .eq("name", sourceCampaign.campaign_type)
    .maybeSingle();

  if (!sourceType) {
    return {
      ok: false,
      error: `Source campaign type "${sourceCampaign.campaign_type}" not found.`,
    };
  }

  const { data: sourceRegions, error: regionsError } = await supabase
    .from("campaign_type_regions")
    .select("id, region_name, parent_region_name, sort_order")
    .eq("campaign_type_id", sourceType.id)
    .order("sort_order", { ascending: true });

  if (regionsError) {
    return failCopy(regionsError, "Failed to copy campaign type template.");
  }

  if (!sourceRegions || sourceRegions.length === 0) {
    return {
      ok: false,
      error: `Source campaign type "${sourceType.name}" has no template regions to copy.`,
    };
  }

  const sourceRegionIds = sourceRegions.map((r) => r.id);

  const [
    { data: sourceTacticLangs, error: tacticLangError },
    { data: sourceTacticNps, error: tacticNpError },
    { data: sourceLegacyLangs, error: legacyLangError },
  ] = await Promise.all([
    supabase
      .from("campaign_type_region_tactic_languages")
      .select("campaign_type_region_id, tactic_id, variant, language_id")
      .in("campaign_type_region_id", sourceRegionIds),
    supabase
      .from("campaign_type_region_tactic_nameplates")
      .select("campaign_type_region_id, tactic_id, variant, nameplate_id")
      .in("campaign_type_region_id", sourceRegionIds),
    supabase
      .from("campaign_type_region_languages")
      .select("campaign_type_region_id, language_id")
      .in("campaign_type_region_id", sourceRegionIds),
  ]);

  if (tacticLangError) return failCopy(tacticLangError, "Failed to copy campaign type template.");
  if (tacticNpError) return failCopy(tacticNpError, "Failed to copy campaign type template.");
  if (legacyLangError) return failCopy(legacyLangError, "Failed to copy campaign type template.");

  const { data: newRegions, error: insertRegionsError } = await supabase
    .from("campaign_type_regions")
    .insert(
      sourceRegions.map((r) => ({
        campaign_type_id: destType.id,
        region_name: r.region_name,
        parent_region_name: r.parent_region_name,
        sort_order: r.sort_order,
      }))
    )
    .select("id, region_name");

  if (insertRegionsError || !newRegions) {
    return failCopy(insertRegionsError, "Failed to copy template regions."
    );
  }

  const regionIdMap = new Map<string, string>();
  const newByName = new Map(newRegions.map((r) => [r.region_name, r.id]));
  for (const src of sourceRegions) {
    const newId = newByName.get(src.region_name);
    if (newId) regionIdMap.set(src.id, newId);
  }

  const tacticLangRows = (sourceTacticLangs ?? []).flatMap((row) => {
    const newRegionId = regionIdMap.get(row.campaign_type_region_id);
    if (!newRegionId) return [];
    return [
      {
        campaign_type_region_id: newRegionId,
        tactic_id: row.tactic_id,
        variant: row.variant?.trim() || DEFAULT_VARIANT,
        language_id: row.language_id,
      },
    ];
  });

  const tacticNpRows = (sourceTacticNps ?? []).flatMap((row) => {
    const newRegionId = regionIdMap.get(row.campaign_type_region_id);
    if (!newRegionId) return [];
    return [
      {
        campaign_type_region_id: newRegionId,
        tactic_id: row.tactic_id,
        variant: row.variant?.trim() || DEFAULT_VARIANT,
        nameplate_id: row.nameplate_id,
      },
    ];
  });

  const legacyLangRows = (sourceLegacyLangs ?? []).flatMap((row) => {
    const newRegionId = regionIdMap.get(row.campaign_type_region_id);
    if (!newRegionId) return [];
    return [
      {
        campaign_type_region_id: newRegionId,
        language_id: row.language_id,
      },
    ];
  });

  if (tacticLangRows.length > 0) {
    const { error } = await supabase
      .from("campaign_type_region_tactic_languages")
      .insert(tacticLangRows);
    if (error) {
      return failCopy(error, "Failed to copy tactic languages.");
    }
  }

  if (tacticNpRows.length > 0) {
    const { error } = await supabase
      .from("campaign_type_region_tactic_nameplates")
      .insert(tacticNpRows);
    if (error) {
      return failCopy(error, "Failed to copy tactic nameplates.");
    }
  }

  if (legacyLangRows.length > 0) {
    const { error } = await supabase
      .from("campaign_type_region_languages")
      .insert(legacyLangRows);
    if (error) {
      return failCopy(error, "Failed to copy region languages.");
    }
  }

  return {
    ok: true,
    seeded: true,
    sourceType: sourceType.name,
    destinationType: destName,
    regionCount: newRegions.length,
    tacticLangCount: tacticLangRows.length,
    tacticNpCount: tacticNpRows.length,
    legacyLangCount: legacyLangRows.length,
  };
}
