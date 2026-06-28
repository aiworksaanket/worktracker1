import { createClient } from "@/lib/supabase/server";
import {
  DashboardClient,
  type RegionSummary,
  type TacticSummary,
} from "@/components/dashboard-client";

// ── Local DB row types ────────────────────────────────────────────────────────

type CampaignRow = { id: string; name: string; campaign_type: string };

type StructureRow = {
  id: string;
  region_name: string;
  tactic_id: string;
  tactics: { name: string } | null;
};

type ItemRow = {
  campaign_structure_id: string;
  nameplate_id: string;
  language_id: string;
  status: string;
};

type LangRow = { id: string; code: string };
type NpRow = { id: string; name: string };
type CampaignTypeRow = { name: string };

// ── Page ──────────────────────────────────────────────────────────────────────

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { type: rawType } = await searchParams;

  const supabase = await createClient();

  // ── Round 1: lookup tables + all campaigns + active campaign types ──────────
  const [
    { data: allCampaigns },
    { data: languages },
    { data: nameplates },
    { data: dbCampaignTypes },
  ] = await Promise.all([
    supabase
      .from("campaigns")
      .select("id, name, campaign_type")
      .order("created_at", { ascending: false })
      .returns<CampaignRow[]>(),
    supabase.from("languages").select("id, code").returns<LangRow[]>(),
    supabase.from("nameplates").select("id, name").returns<NpRow[]>(),
    supabase
      .from("campaign_types")
      .select("name")
      .eq("active", true)
      .order("created_at", { ascending: true })
      .returns<CampaignTypeRow[]>(),
  ]);

  // Build the selector list from campaign types that have at least one campaign.
  // Ordering: DB campaign_types order first (preserves user-defined sort),
  // then any legacy types found in campaigns that are no longer in the table.
  // Types in campaign_types with zero campaigns are intentionally excluded —
  // they are template-only and have nothing to display on the Dashboard.
  const campaignTypesWithCampaigns = new Set(
    (allCampaigns ?? []).map((c) => c.campaign_type)
  );
  const dbTypeNames = (dbCampaignTypes ?? []).map((t) => t.name);
  const seenDbNames = new Set(dbTypeNames);
  const campaignTypes = [
    // DB-ordered types that have at least one campaign
    ...dbTypeNames.filter((name) => campaignTypesWithCampaigns.has(name)),
    // Legacy types present in campaigns but no longer in campaign_types table
    ...[...campaignTypesWithCampaigns]
      .filter((n) => !seenDbNames.has(n))
      .sort(),
  ];

  const selectedType = rawType ?? campaignTypes[0] ?? "P&S";

  // Most-recent campaign of the selected type.
  const campaign =
    (allCampaigns ?? []).find((c) => c.campaign_type === selectedType) ?? null;

  if (!campaign) {
    return (
      <DashboardClient
        campaignTypes={campaignTypes}
        selectedType={selectedType}
        campaign={null}
        regions={[]}
      />
    );
  }

  // ── Round 2: structures + tracker items ────────────────────────────────────
  const { data: structures } = await supabase
    .from("campaign_structures")
    .select("id, region_name, tactic_id, tactics(name)")
    .eq("campaign_id", campaign.id)
    .returns<StructureRow[]>();

  const structureIds = (structures ?? []).map((s) => s.id);

  const { data: trackerItems } =
    structureIds.length > 0
      ? await supabase
          .from("campaign_tracker_items")
          .select("campaign_structure_id, nameplate_id, language_id, status")
          .in("campaign_structure_id", structureIds)
          .returns<ItemRow[]>()
      : { data: [] as ItemRow[] };

  // ── Build lookup maps ──────────────────────────────────────────────────────
  const langMap = new Map((languages ?? []).map((l) => [l.id, l.code]));
  const npMap = new Map((nameplates ?? []).map((n) => [n.id, n.name]));

  // ── Group: region → tactic → items ────────────────────────────────────────
  // Map<regionName, Map<tacticId, { tacticName, items }>>
  const regionMap = new Map<
    string,
    Map<string, { tacticName: string; items: ItemRow[] }>
  >();

  for (const s of structures ?? []) {
    if (!regionMap.has(s.region_name)) {
      regionMap.set(s.region_name, new Map());
    }
    const tacticMap = regionMap.get(s.region_name)!;
    const sItems = (trackerItems ?? []).filter(
      (i) => i.campaign_structure_id === s.id
    );
    tacticMap.set(s.tactic_id, {
      tacticName: s.tactics?.name ?? s.tactic_id,
      items: sItems,
    });
  }

  // ── Build serialisable RegionSummary[] ─────────────────────────────────────
  const regions: RegionSummary[] = Array.from(regionMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([regionName, tacticMap]) => {
      const tactics: TacticSummary[] = Array.from(tacticMap.entries())
        .sort(([, a], [, b]) => a.tacticName.localeCompare(b.tacticName))
        .map(([tacticId, { tacticName, items }]) => {
          // Group pending items by nameplate → collect sorted language codes
          const pendingByNp = new Map<
            string,
            { name: string; codes: string[] }
          >();
          for (const item of items) {
            if (item.status === "live") continue;
            if (!pendingByNp.has(item.nameplate_id)) {
              pendingByNp.set(item.nameplate_id, {
                name: npMap.get(item.nameplate_id) ?? item.nameplate_id,
                codes: [],
              });
            }
            pendingByNp
              .get(item.nameplate_id)!
              .codes.push(langMap.get(item.language_id) ?? item.language_id);
          }

          return {
            id: tacticId,
            name: tacticName,
            totalItems: items.length,
            liveItems: items.filter((i) => i.status === "live").length,
            pendingGroups: Array.from(pendingByNp.entries()).map(
              ([id, { name, codes }]) => ({
                nameplate_id: id,
                nameplate_name: name,
                language_codes: codes.slice().sort(),
              })
            ),
          };
        });

      const totalItems = tactics.reduce((s, t) => s + t.totalItems, 0);
      const liveItems = tactics.reduce((s, t) => s + t.liveItems, 0);

      return { name: regionName, tactics, totalItems, liveItems };
    });

  return (
    <DashboardClient
      campaignTypes={campaignTypes}
      selectedType={selectedType}
      campaign={{ id: campaign.id, name: campaign.name }}
      regions={regions}
    />
  );
}
