import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { variantKey } from "@/lib/variants";
import { buildTacticLangIdsForRegion } from "@/lib/tactic-languages";
import { CampaignTypeBuilder } from "@/components/campaign-type-builder";
import type {
  CampaignType,
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
  CampaignTypeRegionTacticLanguage,
  CampaignTypeRegionTacticNameplate,
  Language,
  Nameplate,
  Profile,
  Tactic,
} from "@/types/database";

export default async function CampaignTypeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [
    { data: campaignType },
    { data: profile },
    { data: allLanguages },
    { data: allNameplates },
    { data: allTactics },
    { data: typeRegions },
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("*")
      .eq("id", id)
      .single()
      .returns<CampaignType>(),
    supabase
      .from("profiles")
      .select("role")
      .eq("id", user!.id)
      .single()
      .returns<Pick<Profile, "role">>(),
    supabase
      .from("languages")
      .select("*")
      .eq("active", true)
      .order("code")
      .returns<Language[]>(),
    supabase
      .from("nameplates")
      .select("*")
      .eq("active", true)
      .order("name")
      .returns<Nameplate[]>(),
    supabase
      .from("tactics")
      .select("*")
      .eq("active", true)
      .order("name")
      .returns<Tactic[]>(),
    supabase
      .from("campaign_type_regions")
      .select("*")
      .eq("campaign_type_id", id)
      .order("sort_order", { ascending: true })
      .returns<CampaignTypeRegion[]>(),
  ]);

  if (!campaignType) notFound();

  const regionIds = (typeRegions ?? []).map((r) => r.id);
  const tactics = allTactics ?? [];

  const [{ data: regionLangs }, { data: tacticLangs }, { data: tacticNameplates }] =
    regionIds.length > 0
      ? await Promise.all([
          supabase
            .from("campaign_type_region_languages")
            .select("*")
            .in("campaign_type_region_id", regionIds)
            .returns<CampaignTypeRegionLanguage[]>(),
          supabase
            .from("campaign_type_region_tactic_languages")
            .select("*")
            .in("campaign_type_region_id", regionIds)
            .returns<CampaignTypeRegionTacticLanguage[]>(),
          supabase
            .from("campaign_type_region_tactic_nameplates")
            .select("*")
            .in("campaign_type_region_id", regionIds)
            .returns<CampaignTypeRegionTacticNameplate[]>(),
        ])
      : [
          { data: [] as CampaignTypeRegionLanguage[] },
          { data: [] as CampaignTypeRegionTacticLanguage[] },
          { data: [] as CampaignTypeRegionTacticNameplate[] },
        ];

  const legacyLangsByRegion = new Map<string, string[]>();
  for (const rl of regionLangs ?? []) {
    if (!legacyLangsByRegion.has(rl.campaign_type_region_id))
      legacyLangsByRegion.set(rl.campaign_type_region_id, []);
    legacyLangsByRegion.get(rl.campaign_type_region_id)!.push(rl.language_id);
  }

  const npByRegionTactic = new Map<string, Map<string, string[]>>();
  for (const tn of tacticNameplates ?? []) {
    if (!npByRegionTactic.has(tn.campaign_type_region_id))
      npByRegionTactic.set(tn.campaign_type_region_id, new Map());
    const byKey = npByRegionTactic.get(tn.campaign_type_region_id)!;
    const key = variantKey(tn.tactic_id, tn.variant ?? "Regular");
    const arr = byKey.get(key) ?? [];
    arr.push(tn.nameplate_id);
    byKey.set(key, arr);
  }

  const initialRegions = (typeRegions ?? []).map((r) => {
    const byKey = npByRegionTactic.get(r.id);
    const tacticNameplateIds: Record<string, string[]> = {};
    if (byKey) {
      for (const [key, ids] of byKey) {
        tacticNameplateIds[key] = ids;
      }
    }
    return {
      ...r,
      tacticLangIds: buildTacticLangIdsForRegion(
        legacyLangsByRegion.get(r.id) ?? [],
        tacticLangs ?? [],
        r.id,
        tacticNameplateIds,
        tactics
      ),
      tacticNameplateIds,
    };
  });

  return (
    <div className="h-full flex flex-col">
      <CampaignTypeBuilder
        campaignType={campaignType}
        initialRegions={initialRegions}
        allLanguages={allLanguages ?? []}
        allNameplates={allNameplates ?? []}
        allTactics={tactics}
        userRole={profile?.role ?? "team"}
      />
    </div>
  );
}
