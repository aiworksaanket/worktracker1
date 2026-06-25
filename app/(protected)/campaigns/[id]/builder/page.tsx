import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { StructureBuilderV2 } from "@/components/structure-builder-v2";
import type {
  Campaign,
  CampaignTypeRegion,
  CampaignTypeRegionLanguage,
  Language,
  Nameplate,
  Profile,
  Tactic,
} from "@/types/database";

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
};
type StructureLangRow = { campaign_structure_id: string; language_id: string };
type StructureNpRow = { campaign_structure_id: string; nameplate_id: string };

export default async function BuilderV2Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // ── Round 1 (parallel) ────────────────────────────────────────────────────
  const [
    { data: campaign },
    { data: profile },
    { data: tactics },
    { data: allLanguages },
    { data: allNameplates },
    { data: structures },
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .single()
      .returns<Campaign>(),
    supabase
      .from("profiles")
      .select("role")
      .eq("id", user!.id)
      .single()
      .returns<Pick<Profile, "role">>(),
    supabase
      .from("tactics")
      .select("*")
      .eq("active", true)
      .order("name")
      .returns<Tactic[]>(),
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
      .from("campaign_structures")
      .select("id, region_name, tactic_id")
      .eq("campaign_id", id)
      .returns<StructureRow[]>(),
  ]);

  if (!campaign) notFound();

  // ── DB template: fetch campaign type regions + default languages ───────────
  let dbTemplateRegions: { region: string; parent: string | null; defaultLangIds: string[] }[] = [];

  const { data: campaignTypeRow } = await supabase
    .from("campaign_types")
    .select("id")
    .eq("name", campaign.campaign_type)
    .maybeSingle();

  if (campaignTypeRow) {
    const { data: typeRegions } = await supabase
      .from("campaign_type_regions")
      .select("*")
      .eq("campaign_type_id", campaignTypeRow.id)
      .order("sort_order", { ascending: true })
      .returns<CampaignTypeRegion[]>();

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

    dbTemplateRegions = (typeRegions ?? []).map((r) => ({
      region: r.region_name,
      parent: r.parent_region_name,
      defaultLangIds: langsByRegion.get(r.id) ?? [],
    }));
  }

  const structureIds = (structures ?? []).map((s) => s.id);

  // ── Round 2: existing language + nameplate selections ─────────────────────
  const [{ data: structureLangs }, { data: structureNps }] = await Promise.all(
    structureIds.length > 0
      ? [
          supabase
            .from("campaign_structure_languages")
            .select("campaign_structure_id, language_id")
            .in("campaign_structure_id", structureIds)
            .returns<StructureLangRow[]>(),
          supabase
            .from("campaign_structure_nameplates")
            .select("campaign_structure_id, nameplate_id")
            .in("campaign_structure_id", structureIds)
            .returns<StructureNpRow[]>(),
        ]
      : [
          Promise.resolve({ data: [] as StructureLangRow[], error: null }),
          Promise.resolve({ data: [] as StructureNpRow[], error: null }),
        ]
  );

  // ── Build existing structure objects for the client component ─────────────
  const langsByStructure = new Map<string, string[]>();
  for (const row of structureLangs ?? []) {
    if (!langsByStructure.has(row.campaign_structure_id))
      langsByStructure.set(row.campaign_structure_id, []);
    langsByStructure.get(row.campaign_structure_id)!.push(row.language_id);
  }

  const npsByStructure = new Map<string, string[]>();
  for (const row of structureNps ?? []) {
    if (!npsByStructure.has(row.campaign_structure_id))
      npsByStructure.set(row.campaign_structure_id, []);
    npsByStructure.get(row.campaign_structure_id)!.push(row.nameplate_id);
  }

  const existingStructures = (structures ?? []).map((s) => ({
    id: s.id,
    region_name: s.region_name,
    tactic_id: s.tactic_id,
    langIds: langsByStructure.get(s.id) ?? [],
    nameplateIds: npsByStructure.get(s.id) ?? [],
  }));

  return (
    <div className="h-full flex flex-col">
      <StructureBuilderV2
        campaign={campaign}
        tactics={tactics ?? []}
        allLanguages={allLanguages ?? []}
        allNameplates={allNameplates ?? []}
        userRole={profile?.role ?? "team"}
        existingStructures={existingStructures}
        dbTemplateRegions={dbTemplateRegions}
      />
    </div>
  );
}
