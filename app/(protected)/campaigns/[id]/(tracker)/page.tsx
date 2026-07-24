import dynamic from "next/dynamic";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getSessionProfile } from "@/lib/auth";
import { loadSidebarNavData } from "@/lib/nav/sidebar-data";
import { createClient } from "@/lib/supabase/server";
import { TrackerPageEnter } from "@/components/tracker-page-enter";
import { TrackerLoadingSkeleton } from "@/components/tracker-loading-skeleton";
import type { StructureData } from "@/components/tracker-workspace";
import type { Campaign, Language, Nameplate, TrackerItem } from "@/types/database";

export const metadata: Metadata = {
  title: "Tracker",
};

/** Lazy-load DnD Tracker client — keeps initial route JS smaller. */
const TrackerWorkspace = dynamic(
  () =>
    import("@/components/tracker-workspace").then((m) => ({
      default: m.TrackerWorkspace,
    })),
  { loading: () => <TrackerLoadingSkeleton /> }
);

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  variant: string;
  tactics: { name: string } | null;
};
type StructureNpRow = { campaign_structure_id: string; nameplate_id: string };
type StructureLangRow = { campaign_structure_id: string; language_id: string };
type RegionParentRow = { region_name: string; parent_region_name: string | null };

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const session = await getSessionProfile();

  // ── Round 1 (parallel) — reuse cached sidebar nav; keep full lang/np maps ──
  // Languages/nameplates intentionally include inactive rows so existing tracker
  // items still resolve display names (previous behavior).
  const [
    { data: campaign },
    { data: structures },
    { data: allLanguages },
    { data: allNameplates },
    sidebarNav,
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select("*")
      .eq("id", id)
      .single()
      .returns<Campaign>(),
    supabase
      .from("campaign_structures")
      .select("id, region_name, tactic_id, variant, tactics(name)")
      .eq("campaign_id", id)
      .returns<StructureRow[]>(),
    supabase.from("languages").select("*").returns<Language[]>(),
    supabase.from("nameplates").select("*").returns<Nameplate[]>(),
    loadSidebarNavData(),
  ]);

  if (!campaign) notFound();

  const structureIds = (structures ?? []).map((s) => s.id);

  // Tracker history filters by campaign type name (not individual campaigns).
  const campaignTypeLinks = sidebarNav.campaignGroups.map((g) => ({
    name: g.typeName,
    href: g.campaigns[0]?.href ?? "/tracker",
  }));

  // ── Round 2 (parallel): joins + items + campaign type id ─────────────────
  const campaignTypeName = campaign.campaign_type;

  const [
    { data: structureNps },
    { data: structureLangs },
    { data: allTrackerItems },
    { data: campaignTypeRow },
  ] = await Promise.all([
    structureIds.length > 0
      ? supabase
          .from("campaign_structure_nameplates")
          .select("campaign_structure_id, nameplate_id")
          .in("campaign_structure_id", structureIds)
          .returns<StructureNpRow[]>()
      : Promise.resolve({ data: [] as StructureNpRow[] }),
    structureIds.length > 0
      ? supabase
          .from("campaign_structure_languages")
          .select("campaign_structure_id, language_id")
          .in("campaign_structure_id", structureIds)
          .returns<StructureLangRow[]>()
      : Promise.resolve({ data: [] as StructureLangRow[] }),
    structureIds.length > 0
      ? supabase
          .from("campaign_tracker_items")
          .select("*")
          .in("campaign_structure_id", structureIds)
          .returns<TrackerItem[]>()
      : Promise.resolve({ data: [] as TrackerItem[] }),
    supabase
      .from("campaign_types")
      .select("id")
      .eq("name", campaignTypeName)
      .maybeSingle(),
  ]);

  const regionParents: Record<string, string | null> = {};
  if (campaignTypeRow?.id) {
    const { data: typeRegions } = await supabase
      .from("campaign_type_regions")
      .select("region_name, parent_region_name")
      .eq("campaign_type_id", campaignTypeRow.id)
      .returns<RegionParentRow[]>();

    for (const r of typeRegions ?? []) {
      regionParents[r.region_name] = r.parent_region_name;
    }
  }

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
    variant: s.variant ?? "Regular",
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
    <TrackerPageEnter>
      <TrackerWorkspace
        campaignName={campaign.name}
        campaignId={id}
        userRole={session?.profile.role ?? "team"}
        campaignStatus={campaign.status}
        structures={structureData}
        allTrackerItems={allTrackerItems ?? []}
        nameplateNames={nameplateNames}
        languageCodes={languageCodes}
        campaignTypeName={campaignTypeName}
        campaignTypeLinks={campaignTypeLinks}
        regionParents={regionParents}
      />
    </TrackerPageEnter>
  );
}
