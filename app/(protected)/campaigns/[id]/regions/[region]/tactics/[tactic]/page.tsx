import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { TrackerHeader } from "@/components/tracker-header";
import { TrackerBoard, type TrackerGroup } from "@/components/tracker-board";
import type {
  Campaign,
  Language,
  Nameplate,
  Profile,
  TrackerItem,
} from "@/types/database";

type StructureRow = { id: string; tactic_id: string };
type StructureNameplateRow = { nameplate_id: string };
type StructureLanguageRow = { language_id: string };

/** Groups tracker items by nameplate, sorted alphabetically within each group. */
function buildTrackerGroups(
  items: TrackerItem[],
  npMap: Map<string, string>,
  langMap: Map<string, string>
): TrackerGroup[] {
  const grouped = new Map<
    string,
    { name: string; langs: TrackerGroup["languages"] }
  >();
  for (const item of items) {
    if (!grouped.has(item.nameplate_id)) {
      grouped.set(item.nameplate_id, {
        name: npMap.get(item.nameplate_id) ?? item.nameplate_id,
        langs: [],
      });
    }
    grouped.get(item.nameplate_id)!.langs.push({
      code: langMap.get(item.language_id) ?? item.language_id,
      itemId: item.id,
      currentStatus: item.status as "pending" | "live",
    });
  }
  return Array.from(grouped.entries()).map(([nameplate_id, { name, langs }]) => ({
    nameplate_id,
    nameplate_name: name,
    languages: langs.sort((a, b) => a.code.localeCompare(b.code)),
  }));
}

export default async function TacticTrackerPage({
  params,
}: {
  params: Promise<{ id: string; region: string; tactic: string }>;
}) {
  const {
    id,
    region: regionParam,
    tactic: tacticParam,
  } = await params;

  // Next.js app router decodes path params, but explicit decode is safe.
  const region = decodeURIComponent(regionParam);
  const tacticName = decodeURIComponent(tacticParam);

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // ── Phase 1: parallel ──────────────────────────────────────────────────────
  const [
    { data: campaign },
    { data: profile },
    { data: tacticRow },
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
      .from("tactics")
      .select("id")
      .eq("name", tacticName)
      .maybeSingle()
      .returns<{ id: string } | null>(),
    supabase
      .from("campaign_structures")
      .select("id, tactic_id")
      .eq("campaign_id", id)
      .eq("region_name", region)
      .returns<StructureRow[]>(),
    supabase.from("languages").select("*").returns<Language[]>(),
    supabase.from("nameplates").select("*").returns<Nameplate[]>(),
  ]);

  if (!campaign || !tacticRow) notFound();

  const matchingStructure = (structures ?? []).find(
    (s) => s.tactic_id === tacticRow.id
  );
  if (!matchingStructure) notFound();

  // ── Phase 2: parallel ──────────────────────────────────────────────────────
  // Fetch structure's nameplate+language scope and all campaign tracker items.
  const [
    { data: structureNps },
    { data: structureLangs },
    { data: allTrackerItems },
  ] = await Promise.all([
    supabase
      .from("campaign_structure_nameplates")
      .select("nameplate_id")
      .eq("campaign_structure_id", matchingStructure.id)
      .returns<StructureNameplateRow[]>(),
    supabase
      .from("campaign_structure_languages")
      .select("language_id")
      .eq("campaign_structure_id", matchingStructure.id)
      .returns<StructureLanguageRow[]>(),
    supabase
      .from("campaign_tracker_items")
      .select("*")
      .eq("campaign_id", id)
      .returns<TrackerItem[]>(),
  ]);

  // Filter tracker items to only those belonging to this structure's scope.
  const nameplateIds = new Set((structureNps ?? []).map((n) => n.nameplate_id));
  const languageIds = new Set((structureLangs ?? []).map((l) => l.language_id));

  const filteredItems = (allTrackerItems ?? []).filter(
    (item) =>
      nameplateIds.has(item.nameplate_id) && languageIds.has(item.language_id)
  );

  const pendingItems = filteredItems.filter((i) => i.status === "pending");
  const liveItems = filteredItems.filter((i) => i.status === "live");

  const langMap = new Map((allLanguages ?? []).map((l) => [l.id, l.code]));
  const npMap = new Map((allNameplates ?? []).map((n) => [n.id, n.name]));

  const pendingGroups = buildTrackerGroups(pendingItems, npMap, langMap);
  const liveGroups = buildTrackerGroups(liveItems, npMap, langMap);

  const totalItems = filteredItems.length;
  const liveCount = liveItems.length;
  const userRole = profile?.role ?? "team";
  const backHref = `/campaigns/${id}/regions/${encodeURIComponent(region)}`;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 flex flex-col gap-8">
      <TrackerHeader
        campaignName={campaign.name}
        region={region}
        tactic={tacticName}
        totalItems={totalItems}
        liveCount={liveCount}
      />
      <TrackerBoard
        pendingGroups={pendingGroups}
        liveGroups={liveGroups}
        campaignId={id}
        userRole={userRole}
        campaignStatus={campaign.status}
        backHref={backHref}
      />
    </div>
  );
}
