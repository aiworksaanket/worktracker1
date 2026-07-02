import { notFound, redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { variantKey } from "@/lib/variants";
import { buildTacticLangIdsForRegion } from "@/lib/tactic-languages";
import { CampaignTypeBuilder } from "@/components/campaign-type-builder";
import type {
  Campaign,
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

export default async function CampaignWorkspacePage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // ── Round 1: campaign + user profile + global libraries in parallel ─────────
  const [
    { data: campaign },
    { data: profile },
    { data: allLanguages },
    { data: allNameplates },
    { data: allTactics },
    { data: structureRows },
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*")
      .eq("id", campaignId)
      .single()
      .returns<Campaign>(),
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
      .from("campaign_structures")
      .select("id")
      .eq("campaign_id", campaignId)
      .returns<{ id: string }[]>(),
  ]);

  if (!campaign) notFound();

  // ── Round 2: find the campaign type row by name (or create it) ───────────
  let { data: campaignType } = await supabase
    .from("campaign_types")
    .select("*")
    .eq("name", campaign.campaign_type)
    .maybeSingle()
    .returns<CampaignType>();

  // If no campaign_types row exists for this campaign's type, auto-create it.
  // This happens when a campaign was created with a free-text type name that
  // was never formally registered in the campaign_types table.
  if (!campaignType) {
    const { data: newType, error: createErr } = await supabase
      .from("campaign_types")
      .insert({ name: campaign.campaign_type, active: true })
      .select("*")
      .single()
      .returns<CampaignType>();

    if (!createErr && newType) {
      campaignType = newType;
    } else {
      // Concurrent insert — retry the lookup before giving up.
      const { data: retryType } = await supabase
        .from("campaign_types")
        .select("*")
        .eq("name", campaign.campaign_type)
        .maybeSingle()
        .returns<CampaignType>();
      campaignType = retryType;
    }
  }

  // If we still have no row (permissions error, etc.), go to the Campaign
  // Builder home rather than showing a broken page.
  if (!campaignType) {
    redirect("/campaign-builder");
  }

  // ── Round 3: campaign type regions + their lang/nameplate defaults ─────────
  const { data: typeRegions } = await supabase
    .from("campaign_type_regions")
    .select("*")
    .eq("campaign_type_id", campaignType.id)
    .order("sort_order", { ascending: true })
    .returns<CampaignTypeRegion[]>();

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

  // ── Build initialRegions with tactic-specific lang/nameplate defaults ────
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
        campaignType={campaignType!}
        initialRegions={initialRegions}
        allLanguages={allLanguages ?? []}
        allNameplates={allNameplates ?? []}
        allTactics={tactics}
        userRole={profile?.role ?? "team"}
        campaign={{
          id: campaign.id,
          name: campaign.name,
          campaign_type: campaign.campaign_type,
          status: campaign.status,
          structureCount: structureRows?.length ?? 0,
        }}
      />
    </div>
  );
}
