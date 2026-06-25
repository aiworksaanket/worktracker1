import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { CreateCampaignTypeForm } from "@/components/create-campaign-type-form";
import type { CampaignType, CampaignTypeRegion, Profile } from "@/types/database";

type TypeWithCount = CampaignType & { regionCount: number };

export default async function CampaignTypesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: profile }, { data: campaignTypes }, { data: allRegions }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("role")
        .eq("id", user!.id)
        .single()
        .returns<Pick<Profile, "role">>(),
      supabase
        .from("campaign_types")
        .select("*")
        .eq("active", true)
        .order("created_at", { ascending: true })
        .returns<CampaignType[]>(),
      supabase
        .from("campaign_type_regions")
        .select("campaign_type_id")
        .returns<Pick<CampaignTypeRegion, "campaign_type_id">[]>(),
    ]);

  const isAdmin = profile?.role === "admin";

  const regionCounts: Record<string, number> = {};
  for (const r of allRegions ?? []) {
    regionCounts[r.campaign_type_id] = (regionCounts[r.campaign_type_id] ?? 0) + 1;
  }

  const types: TypeWithCount[] = (campaignTypes ?? []).map((ct) => ({
    ...ct,
    regionCount: regionCounts[ct.id] ?? 0,
  }));

  return (
    <main className="mx-auto max-w-3xl flex flex-col gap-8 p-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Campaign Types</h1>
        {isAdmin && <CreateCampaignTypeForm />}
      </div>

      {types.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No campaign types yet. Create one to get started.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {types.map((ct) => (
            <div
              key={ct.id}
              className="flex items-center justify-between rounded-lg border border-border bg-card px-5 py-4"
            >
              <div className="flex flex-col gap-0.5">
                <span className="font-semibold text-foreground">{ct.name}</span>
                <span className="text-xs text-muted-foreground">
                  {ct.regionCount} region{ct.regionCount !== 1 ? "s" : ""}
                </span>
              </div>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={`/campaign-types/${ct.id}`}>Open Builder</Link>}
              />
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
