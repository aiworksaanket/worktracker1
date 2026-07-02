import { createClient } from "@/lib/supabase/server";
import { isAdmin as getIsAdmin } from "@/lib/auth";
import { fetchNameplateUsageMap } from "@/lib/nameplate-usage";
import { NameplatesManager } from "@/components/nameplates-manager";
import type { Nameplate } from "@/types/database";

export default async function CampaignBuilderNameplatesPage() {
  const supabase = await createClient();
  const isAdmin = await getIsAdmin();

  const { data: nameplates } = await supabase
    .from("nameplates")
    .select("*")
    .eq("active", true)
    .order("name", { ascending: true })
    .returns<Nameplate[]>();

  const list = nameplates ?? [];
  const usageMap = await fetchNameplateUsageMap(
    supabase,
    list.map((np) => np.id)
  );

  const usageById = Object.fromEntries(usageMap);

  return (
    <main className="mx-auto w-full max-w-[1100px] px-8 pb-8 pt-6">
      <NameplatesManager
        nameplates={list}
        isAdmin={isAdmin}
        usageById={usageById}
      />
    </main>
  );
}
