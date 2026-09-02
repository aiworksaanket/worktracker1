import { notFound } from "next/navigation";

import { getSessionProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { variantKey } from "@/lib/variants";
import { buildTacticLangIdsForRegion } from "@/lib/tactic-languages";
import {
  fetchAllNameplateGroupViews,
  fetchNameplateGroupsForCampaignType,
  resolveBuilderNameplateCatalog,
} from "@/lib/nameplate-groups";
import { CampaignTypeBuilder } from "@/components/campaign-type-builder";
import { CampaignTypeNameplateGroupsPanel } from "@/components/campaign-type-nameplate-groups-panel";
import type {
  CampaignType,
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
  CampaignTypeRegionTacticLanguage,
  CampaignTypeRegionTacticNameplate,
  Language,
  Nameplate,
  Tactic,
} from "@/types/database";

export default async function CampaignTypeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const session = await getSessionProfile();

  const [
    { data: campaignType },
    { data: allLanguages },
    { data: allNameplates },
    { data: allTactics },
    { data: typeRegions },
    allNameplateGroups,
    typeNameplateGroups,
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("*")
      .eq("id", id)
      .single()
      .returns<CampaignType>(),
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
    fetchAllNameplateGroupViews(supabase),
    fetchNameplateGroupsForCampaignType(supabase, id),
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

  const nameplateCatalog = resolveBuilderNameplateCatalog(
    typeNameplateGroups,
    allNameplateGroups
  );

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="shrink-0 px-6 pt-4">
        <CampaignTypeNameplateGroupsPanel
          campaignTypeId={campaignType.id}
          allGroups={allNameplateGroups}
          selectedGroupIds={typeNameplateGroups.map((g) => g.id)}
          isAdmin={session?.profile.role === "admin"}
        />
      </div>
      <div className="min-h-0 flex-1">
        <CampaignTypeBuilder
          campaignType={campaignType}
          initialRegions={initialRegions}
          allLanguages={allLanguages ?? []}
          allNameplates={allNameplates ?? []}
          allTactics={tactics}
          userRole={session?.profile.role ?? "team"}
          nameplateGroups={nameplateCatalog.groups}
          restrictNameplatesToTypeGroups={nameplateCatalog.restrictToTypeGroups}
        />
      </div>
    </div>
  );
}
