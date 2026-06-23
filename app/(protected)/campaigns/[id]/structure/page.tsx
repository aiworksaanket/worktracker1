import Link from "next/link";
import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { StructureBuilderForm } from "@/components/structure-builder-form";
import { StructureList } from "@/components/structure-list";
import type { StructureDisplay } from "@/components/structure-card";
import type {
  Campaign,
  CampaignStructure,
  CampaignStructureLanguage,
  CampaignStructureNameplate,
  Language,
  Nameplate,
  Profile,
  Tactic,
} from "@/types/database";

export default async function StructurePage({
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
    { data: campaign },
    { data: profile },
    { data: tactics },
    { data: languages },
    { data: nameplates },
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
      .select("*")
      .eq("campaign_id", id)
      .order("created_at", { ascending: true })
      .returns<CampaignStructure[]>(),
  ]);

  if (!campaign) notFound();

  // Builder is hidden for team users and for non-active campaigns.
  const canBuild =
    profile?.role === "admin" && campaign.status === "active";

  const structureIds = (structures ?? []).map((s) => s.id);

  const [{ data: structureLangs }, { data: structureNps }] = await Promise.all(
    structureIds.length > 0
      ? [
          supabase
            .from("campaign_structure_languages")
            .select("*")
            .in("campaign_structure_id", structureIds)
            .returns<CampaignStructureLanguage[]>(),
          supabase
            .from("campaign_structure_nameplates")
            .select("*")
            .in("campaign_structure_id", structureIds)
            .returns<CampaignStructureNameplate[]>(),
        ]
      : [
          Promise.resolve({ data: [] as CampaignStructureLanguage[] }),
          Promise.resolve({ data: [] as CampaignStructureNameplate[] }),
        ]
  );

  const tacticMap = new Map((tactics ?? []).map((t) => [t.id, t.name]));
  const langMap = new Map((languages ?? []).map((l) => [l.id, l.code]));
  const npMap = new Map((nameplates ?? []).map((n) => [n.id, n.name]));

  const structureDisplays: StructureDisplay[] = (structures ?? []).map((s) => {
    const langs = (structureLangs ?? [])
      .filter((sl) => sl.campaign_structure_id === s.id)
      .map((sl) => langMap.get(sl.language_id) ?? sl.language_id);

    const nps = (structureNps ?? [])
      .filter((sn) => sn.campaign_structure_id === s.id)
      .map((sn) => npMap.get(sn.nameplate_id) ?? sn.nameplate_id);

    return {
      id: s.id,
      tactic_name: tacticMap.get(s.tactic_id) ?? s.tactic_id,
      region_name: s.region_name,
      language_codes: langs,
      nameplate_names: nps,
    };
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 flex flex-col gap-8">
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← Campaigns
        </Link>
        <span className="text-muted-foreground">/</span>
        <h1 className="text-xl font-semibold">{campaign.name} — Structure</h1>
      </div>

      {canBuild && (
        <section className="flex flex-col gap-4">
          <h2 className="text-base font-semibold">Add Structure</h2>
          <StructureBuilderForm
            campaignId={id}
            tactics={tactics ?? []}
            languages={languages ?? []}
            nameplates={nameplates ?? []}
          />
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold">Existing Structures</h2>
        <StructureList structures={structureDisplays} />
      </section>
    </div>
  );
}
