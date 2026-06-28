import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { CampaignTypeBuilder } from "@/components/campaign-type-builder";
import type {
  CampaignType,
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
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

  const [{ data: regionLangs }, { data: tacticNameplates }] =
    regionIds.length > 0
      ? await Promise.all([
          supabase
            .from("campaign_type_region_languages")
            .select("*")
            .in("campaign_type_region_id", regionIds)
            .returns<CampaignTypeRegionLanguage[]>(),
          supabase
            .from("campaign_type_region_tactic_nameplates")
            .select("*")
            .in("campaign_type_region_id", regionIds)
            .returns<CampaignTypeRegionTacticNameplate[]>(),
        ])
      : [
          { data: [] as CampaignTypeRegionLanguage[] },
          { data: [] as CampaignTypeRegionTacticNameplate[] },
        ];

  const langsByRegion = new Map<string, string[]>();
  for (const rl of regionLangs ?? []) {
    if (!langsByRegion.has(rl.campaign_type_region_id))
      langsByRegion.set(rl.campaign_type_region_id, []);
    langsByRegion.get(rl.campaign_type_region_id)!.push(rl.language_id);
  }

  // Build: regionId → tacticId → nameplate IDs
  const npByRegionTactic = new Map<string, Map<string, string[]>>();
  for (const tn of tacticNameplates ?? []) {
    if (!npByRegionTactic.has(tn.campaign_type_region_id))
      npByRegionTactic.set(tn.campaign_type_region_id, new Map());
    const byTactic = npByRegionTactic.get(tn.campaign_type_region_id)!;
    const arr = byTactic.get(tn.tactic_id) ?? [];
    arr.push(tn.nameplate_id);
    byTactic.set(tn.tactic_id, arr);
  }

  const initialRegions = (typeRegions ?? []).map((r) => {
    const byTactic = npByRegionTactic.get(r.id);
    const tacticNameplateIds: Record<string, string[]> = {};
    if (byTactic) {
      for (const [tacticId, ids] of byTactic) {
        tacticNameplateIds[tacticId] = ids;
      }
    }
    return {
      ...r,
      defaultLangIds: langsByRegion.get(r.id) ?? [],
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
        allTactics={allTactics ?? []}
        userRole={profile?.role ?? "team"}
      />
    </div>
  );
}
