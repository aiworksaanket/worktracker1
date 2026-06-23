import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { TrackerWorkspace, type StructureData } from "@/components/tracker-workspace";
import type { Campaign, Language, Nameplate, Profile, TrackerItem } from "@/types/database";

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  tactics: { name: string } | null;
};
type StructureNpRow = { campaign_structure_id: string; nameplate_id: string };
type StructureLangRow = { campaign_structure_id: string; language_id: string };

export default async function CampaignDetailPage({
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
    { data: structures },
    { data: allLanguages },
    { data: allNameplates },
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
      .from("campaign_structures")
      .select("id, region_name, tactic_id, tactics(name)")
      .eq("campaign_id", id)
      .returns<StructureRow[]>(),
    supabase.from("languages").select("*").returns<Language[]>(),
    supabase.from("nameplates").select("*").returns<Nameplate[]>(),
  ]);

  if (!campaign) notFound();

  const structureIds = (structures ?? []).map((s) => s.id);

  // ── Round 2 (parallel) ────────────────────────────────────────────────────
  const [
    { data: structureNps },
    { data: structureLangs },
    { data: allTrackerItems },
  ] = await Promise.all(
    structureIds.length > 0
      ? [
          supabase
            .from("campaign_structure_nameplates")
            .select("campaign_structure_id, nameplate_id")
            .in("campaign_structure_id", structureIds)
            .returns<StructureNpRow[]>(),
          supabase
            .from("campaign_structure_languages")
            .select("campaign_structure_id, language_id")
            .in("campaign_structure_id", structureIds)
            .returns<StructureLangRow[]>(),
          supabase
            .from("campaign_tracker_items")
            .select("*")
            .in("campaign_structure_id", structureIds)
            .returns<TrackerItem[]>(),
        ]
      : [
          Promise.resolve({ data: [] as StructureNpRow[], error: null }),
          Promise.resolve({ data: [] as StructureLangRow[], error: null }),
          Promise.resolve({ data: [] as TrackerItem[], error: null }),
        ]
  );

  // ── Build StructureData[] ─────────────────────────────────────────────────
  const npsByStructure = new Map<string, string[]>();
  const langsByStructure = new Map<string, string[]>();
  for (const row of structureNps ?? []) {
    if (!npsByStructure.has(row.campaign_structure_id))
      npsByStructure.set(row.campaign_structure_id, []);
    npsByStructure.get(row.campaign_structure_id)!.push(row.nameplate_id);
  }
  for (const row of structureLangs ?? []) {
    if (!langsByStructure.has(row.campaign_structure_id))
      langsByStructure.set(row.campaign_structure_id, []);
    langsByStructure.get(row.campaign_structure_id)!.push(row.language_id);
  }

  const structureData: StructureData[] = (structures ?? []).map((s) => ({
    id: s.id,
    region: s.region_name,
    tacticId: s.tactic_id,
    tacticName: s.tactics?.name ?? s.tactic_id,
    nameplateIds: npsByStructure.get(s.id) ?? [],
    languageIds: langsByStructure.get(s.id) ?? [],
  }));

  const nameplateNames = Object.fromEntries(
    (allNameplates ?? []).map((n) => [n.id, n.name])
  );
  const languageCodes = Object.fromEntries(
    (allLanguages ?? []).map((l) => [l.id, l.code])
  );

  return (
    <TrackerWorkspace
      campaignName={campaign.name}
      campaignId={id}
      userRole={profile?.role ?? "team"}
      campaignStatus={campaign.status}
      structures={structureData}
      allTrackerItems={allTrackerItems ?? []}
      nameplateNames={nameplateNames}
      languageCodes={languageCodes}
    />
  );
}
