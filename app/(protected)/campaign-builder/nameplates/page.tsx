import { createClient } from "@/lib/supabase/server";
import { isAdmin as getIsAdmin } from "@/lib/auth";
import { fetchAllNameplateGroupViews } from "@/lib/nameplate-groups";
import { fetchNameplateUsageMap } from "@/lib/nameplate-usage";
import { NameplatesManager } from "@/components/nameplates-manager";
import type { CampaignType, CampaignTypeNameplateGroup, Nameplate } from "@/types/database";

export default async function CampaignBuilderNameplatesPage() {
  const supabase = await createClient();
  const isAdmin = await getIsAdmin();

  const [{ data: nameplates }, groups, { data: campaignTypes }, { data: typeLinks }] =
    await Promise.all([
      supabase
        .from("nameplates")
        .select("*")
        .eq("active", true)
        .order("name", { ascending: true })
        .returns<Nameplate[]>(),
      fetchAllNameplateGroupViews(supabase),
      supabase
        .from("campaign_types")
        .select("id, name")
        .returns<Pick<CampaignType, "id" | "name">[]>(),
      supabase
        .from("campaign_type_nameplate_groups")
        .select("campaign_type_id, group_id")
        .returns<Pick<CampaignTypeNameplateGroup, "campaign_type_id" | "group_id">[]>(),
    ]);

  const list = nameplates ?? [];
  const usageMap = await fetchNameplateUsageMap(
    supabase,
    list.map((np) => np.id)
  );

  const typeNameById = new Map((campaignTypes ?? []).map((t) => [t.id, t.name]));
  const typeNamesByGroupId: Record<string, string[]> = {};
  for (const link of typeLinks ?? []) {
    const typeName = typeNameById.get(link.campaign_type_id);
    if (!typeName) continue;
    if (!typeNamesByGroupId[link.group_id]) typeNamesByGroupId[link.group_id] = [];
    typeNamesByGroupId[link.group_id].push(typeName);
  }

  const usageById = Object.fromEntries(usageMap);

  return (
    <main className="mx-auto w-full max-w-[1100px] px-8 pb-8 pt-6">
      <NameplatesManager
        nameplates={list}
        groups={groups}
        isAdmin={isAdmin}
        usageById={usageById}
        typeNamesByGroupId={typeNamesByGroupId}
      />
    </main>
  );
}
