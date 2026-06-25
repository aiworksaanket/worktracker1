import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { CampaignTypeBuilder } from "@/components/campaign-type-builder";
import type {
  CampaignType,
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
  Language,
  Profile,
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
      .from("campaign_type_regions")
      .select("*")
      .eq("campaign_type_id", id)
      .order("sort_order", { ascending: true })
      .returns<CampaignTypeRegion[]>(),
  ]);

  if (!campaignType) notFound();

  const regionIds = (typeRegions ?? []).map((r) => r.id);

  const { data: regionLangs } =
    regionIds.length > 0
      ? await supabase
          .from("campaign_type_region_languages")
          .select("*")
          .in("campaign_type_region_id", regionIds)
          .returns<CampaignTypeRegionLanguage[]>()
      : { data: [] as CampaignTypeRegionLanguage[] };

  const langsByRegion = new Map<string, string[]>();
  for (const rl of regionLangs ?? []) {
    if (!langsByRegion.has(rl.campaign_type_region_id))
      langsByRegion.set(rl.campaign_type_region_id, []);
    langsByRegion.get(rl.campaign_type_region_id)!.push(rl.language_id);
  }

  const initialRegions = (typeRegions ?? []).map((r) => ({
    ...r,
    defaultLangIds: langsByRegion.get(r.id) ?? [],
  }));

  return (
    <div className="h-full flex flex-col">
      <CampaignTypeBuilder
        campaignType={campaignType}
        initialRegions={initialRegions}
        allLanguages={allLanguages ?? []}
        userRole={profile?.role ?? "team"}
      />
    </div>
  );
}
