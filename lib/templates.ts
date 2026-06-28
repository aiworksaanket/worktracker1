import "server-only";

import { createClient } from "@/lib/supabase/server";
import { getTemplate } from "@/lib/campaign-templates";
import type {
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
  CampaignTypeRegionTacticNameplate,
  Language,
} from "@/types/database";

/**
 * Campaign-type template resolution (Data Access Layer, server-only).
 *
 * The database is the single source of truth: a campaign type's template is
 * defined by its `campaign_type_regions` rows and their default languages in
 * `campaign_type_region_languages`. When a type has no region rows yet, we fall
 * back to the in-code template in `lib/campaign-templates.ts` (currently only
 * "P&S" relies on this). The fallback is temporary and will be removed once
 * every campaign type is configured in the database.
 */

export type TemplateRegion = {
  region: string;
  parent: string | null;
  sortOrder: number;
  defaultLangIds: string[];
  /** tacticId → default nameplate IDs for this (region, tactic) in the template. */
  defaultNameplateIdsByTactic: Record<string, string[]>;
};

export type TemplateSource = "db" | "fallback" | "none";

export type ResolvedTemplate = {
  source: TemplateSource;
  regions: TemplateRegion[];
};

/**
 * Resolves the template for a campaign type, DB-first with in-code fallback.
 * Returns `source: "none"` with no regions when neither is available.
 */
export async function resolveCampaignTypeTemplate(
  campaignType: string
): Promise<ResolvedTemplate> {
  const supabase = await createClient();

  const { data: typeRow } = await supabase
    .from("campaign_types")
    .select("id")
    .eq("name", campaignType)
    .maybeSingle();

  if (typeRow) {
    const { data: typeRegions } = await supabase
      .from("campaign_type_regions")
      .select("*")
      .eq("campaign_type_id", typeRow.id)
      .order("sort_order", { ascending: true })
      .returns<CampaignTypeRegion[]>();

    if (typeRegions && typeRegions.length > 0) {
      const regionIds = typeRegions.map((r) => r.id);

      const [{ data: regionLangs }, { data: tacticNameplates }] =
        await Promise.all([
          supabase
            .from("campaign_type_region_languages")
            .select("campaign_type_region_id, language_id")
            .in("campaign_type_region_id", regionIds)
            .returns<
              Pick<
                CampaignTypeRegionLanguage,
                "campaign_type_region_id" | "language_id"
              >[]
            >(),
          supabase
            .from("campaign_type_region_tactic_nameplates")
            .select("campaign_type_region_id, tactic_id, nameplate_id")
            .in("campaign_type_region_id", regionIds)
            .returns<
              Pick<
                CampaignTypeRegionTacticNameplate,
                "campaign_type_region_id" | "tactic_id" | "nameplate_id"
              >[]
            >(),
        ]);

      const langsByRegion = new Map<string, string[]>();
      for (const rl of regionLangs ?? []) {
        const arr = langsByRegion.get(rl.campaign_type_region_id) ?? [];
        arr.push(rl.language_id);
        langsByRegion.set(rl.campaign_type_region_id, arr);
      }

      // Build: regionId → tacticId → nameplate IDs
      const nplatesByRegionTactic = new Map<string, Map<string, string[]>>();
      for (const tn of tacticNameplates ?? []) {
        if (!nplatesByRegionTactic.has(tn.campaign_type_region_id)) {
          nplatesByRegionTactic.set(tn.campaign_type_region_id, new Map());
        }
        const byTactic = nplatesByRegionTactic.get(
          tn.campaign_type_region_id
        )!;
        const arr = byTactic.get(tn.tactic_id) ?? [];
        arr.push(tn.nameplate_id);
        byTactic.set(tn.tactic_id, arr);
      }

      return {
        source: "db",
        regions: typeRegions.map((r) => {
          const byTactic = nplatesByRegionTactic.get(r.id);
          const defaultNameplateIdsByTactic: Record<string, string[]> = {};
          if (byTactic) {
            for (const [tacticId, ids] of byTactic) {
              defaultNameplateIdsByTactic[tacticId] = ids;
            }
          }
          return {
            region: r.region_name,
            parent: r.parent_region_name,
            sortOrder: r.sort_order,
            defaultLangIds: langsByRegion.get(r.id) ?? [],
            defaultNameplateIdsByTactic,
          };
        }),
      };
    }
  }

  // Fallback: in-code template, mapping language codes → ids.
  const fallback = getTemplate(campaignType);
  if (fallback) {
    const { data: languages } = await supabase
      .from("languages")
      .select("id, code")
      .returns<Pick<Language, "id" | "code">[]>();
    const codeToId = new Map((languages ?? []).map((l) => [l.code, l.id]));

      return {
        source: "fallback",
        regions: fallback.regions.map((r, i) => ({
          region: r.region,
          parent: r.parent,
          sortOrder: i + 1,
          defaultLangIds: r.defaultLanguageCodes
            .map((code) => codeToId.get(code))
            .filter((id): id is string => id !== undefined),
          defaultNameplateIdsByTactic: {},
        })),
      };
  }

  return { source: "none", regions: [] };
}
