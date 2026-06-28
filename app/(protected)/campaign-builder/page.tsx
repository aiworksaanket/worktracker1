import Link from "next/link";

import { createClient } from "@/lib/supabase/server";
import { isAdmin as getIsAdmin } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CreateCampaignModal } from "@/components/create-campaign-modal";
import { CampaignTypeRowActions } from "@/components/campaign-type-row-actions";
import { CreateCampaignTypeForm } from "@/components/create-campaign-type-form";
import type { Campaign, CampaignStatus, CampaignType } from "@/types/database";

// ─── local types ─────────────────────────────────────────────────────────────

type CampaignRow = Campaign;

type EnrichedCampaign = CampaignRow & {
  structureCount: number;
};

type CampaignTypeGroup = CampaignType & {
  regionCount: number;
  campaigns: EnrichedCampaign[];
};

// ─── server component ─────────────────────────────────────────────────────────

export default async function CampaignBuilderPage() {
  const supabase = await createClient();
  const isAdmin = await getIsAdmin();

  const [
    { data: rawCampaignTypes },
    { data: rawCampaigns },
    { data: allRegions },
    { data: allStructures },
  ] = await Promise.all([
    supabase
      .from("campaign_types")
      .select("*")
      .order("created_at", { ascending: true })
      .returns<CampaignType[]>(),
    supabase
      .from("campaigns")
      .select("*")
      .order("created_at", { ascending: false })
      .returns<Campaign[]>(),
    supabase
      .from("campaign_type_regions")
      .select("campaign_type_id")
      .returns<{ campaign_type_id: string }[]>(),
    supabase
      .from("campaign_structures")
      .select("campaign_id")
      .returns<{ campaign_id: string }[]>(),
  ]);

  // ── region counts per campaign type ───────────────────────────────────────
  const regionCounts: Record<string, number> = {};
  for (const r of allRegions ?? []) {
    regionCounts[r.campaign_type_id] = (regionCounts[r.campaign_type_id] ?? 0) + 1;
  }

  // ── structure counts per campaign ────────────────────────────────────────
  const structureCounts: Record<string, number> = {};
  for (const s of allStructures ?? []) {
    structureCounts[s.campaign_id] = (structureCounts[s.campaign_id] ?? 0) + 1;
  }

  const campaigns = rawCampaigns ?? [];
  const campaignTypes = rawCampaignTypes ?? [];

  // ── group campaigns by their campaign_type name ──────────────────────────
  const campaignsByType = new Map<string, EnrichedCampaign[]>();
  for (const c of campaigns) {
    const enriched: EnrichedCampaign = { ...c, structureCount: structureCounts[c.id] ?? 0 };
    const arr = campaignsByType.get(c.campaign_type) ?? [];
    arr.push(enriched);
    campaignsByType.set(c.campaign_type, arr);
  }

  // ── build the ordered list of known type groups ───────────────────────────
  const knownTypeNames = new Set(campaignTypes.map((t) => t.name));
  const groups: CampaignTypeGroup[] = (isAdmin ? campaignTypes : campaignTypes.filter((t) => t.active)).map((ct) => ({
    ...ct,
    regionCount: regionCounts[ct.id] ?? 0,
    campaigns: campaignsByType.get(ct.name) ?? [],
  }));

  // ── legacy orphan types (campaigns whose type isn't in campaign_types) ────
  const orphanEntries: Array<{ typeName: string; campaigns: EnrichedCampaign[] }> = [];
  for (const [typeName, typeCampaigns] of campaignsByType) {
    if (!knownTypeNames.has(typeName)) {
      orphanEntries.push({ typeName, campaigns: typeCampaigns });
    }
  }
  orphanEntries.sort((a, b) => a.typeName.localeCompare(b.typeName));

  const hasAnything = groups.length > 0 || orphanEntries.length > 0;

  return (
    <div className="min-h-screen bg-background">
      {/* ── Sticky top bar ───────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 h-16 border-b border-border bg-card/80 backdrop-blur-md flex items-center justify-between px-8">
        <h2 className="text-lg font-bold text-foreground">Campaign Builder</h2>
        {isAdmin && (
          <CreateCampaignModal
            campaigns={campaigns}
            campaignTypes={campaignTypes.filter((t) => t.active)}
          />
        )}
      </header>

      <main className="mx-auto max-w-[1440px] px-8 py-8 flex flex-col gap-10">
        {/* ── Empty state ────────────────────────────────────────────────── */}
        {!hasAnything && (
          <div className="rounded-lg border border-border bg-card p-10 text-center flex flex-col items-center gap-4">
            <p className="text-sm font-semibold text-foreground">No campaigns yet.</p>
            <p className="text-sm text-muted-foreground max-w-sm">
              Create a campaign type to define the template, then create a campaign to
              start tracking work.
            </p>
            {isAdmin && (
              <div className="flex items-center gap-2 mt-2">
                <CreateCampaignTypeForm />
              </div>
            )}
          </div>
        )}

        {/* ── Campaign type folders ──────────────────────────────────────── */}
        {groups.length > 0 && (
          <div className="flex flex-col gap-6">
            {groups.map((group) => (
              <CampaignTypeFolder key={group.id} group={group} isAdmin={isAdmin} />
            ))}
          </div>
        )}

        {/* ── Orphan / legacy campaigns ──────────────────────────────────── */}
        {orphanEntries.length > 0 && (
          <div className="flex flex-col gap-4">
            <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Other Campaigns
            </span>
            <div className="flex flex-col gap-6">
              {orphanEntries.map(({ typeName, campaigns: oc }) => (
                <div key={typeName} className="rounded-lg border border-border bg-card overflow-hidden">
                  <div className="flex items-center gap-3 px-6 py-4 border-b border-border">
                    <h3 className="text-base font-bold text-foreground">{typeName}</h3>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Legacy
                    </span>
                  </div>
                  <div className="divide-y divide-border">
                    {oc.map((c) => (
                      <CampaignRow key={c.id} campaign={c} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// ─── Campaign Type Folder ────────────────────────────────────────────────────

function CampaignTypeFolder({
  group,
  isAdmin,
}: {
  group: CampaignTypeGroup;
  isAdmin: boolean;
}) {
  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Folder header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-border">
        <div className="flex items-center gap-3">
          <h3 className="text-base font-bold text-foreground">{group.name}</h3>
          {!group.active && (
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
              Inactive
            </span>
          )}
          <span className="text-xs text-muted-foreground">
            {group.regionCount} region{group.regionCount !== 1 ? "s" : ""}
          </span>
          <span className="text-xs text-muted-foreground">·</span>
          <span className="text-xs text-muted-foreground">
            {group.campaigns.length} campaign{group.campaigns.length !== 1 ? "s" : ""}
          </span>
        </div>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <CampaignTypeRowActions id={group.id} name={group.name} active={group.active} />
          </div>
        )}
      </div>

      {/* Campaign rows */}
      {group.campaigns.length === 0 ? (
        <div className="px-6 py-10 text-center flex flex-col items-center gap-1.5">
          <p className="text-sm text-muted-foreground">
            No campaigns yet for this type.
          </p>
          {isAdmin && (
            <p className="text-xs text-muted-foreground">
              Use the <strong>Create Campaign</strong> button above to add one.
            </p>
          )}
        </div>
      ) : (
        <div className="divide-y divide-border">
          {group.campaigns.map((c) => (
            <CampaignRow key={c.id} campaign={c} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Campaign Row ────────────────────────────────────────────────────────────

function CampaignRow({ campaign }: { campaign: EnrichedCampaign }) {
  const isGenerated = campaign.structureCount > 0;
  const isArchived  = campaign.status === "archived";
  const isLocked    = campaign.status === "locked";

  // ── Status badge ──────────────────────────────────────────────────────────
  const badge = isArchived
    ? { label: "Archived", style: "border border-border text-muted-foreground" }
    : isLocked
    ? { label: "Locked", style: "border border-border text-muted-foreground" }
    : isGenerated
    ? { label: "Generated", style: "bg-foreground/10 text-foreground" }
    : { label: "Draft", style: "border border-border text-muted-foreground" };

  const dateRange =
    campaign.start_date && campaign.end_date
      ? `${formatDate(campaign.start_date)} – ${formatDate(campaign.end_date)}`
      : campaign.start_date
      ? `From ${formatDate(campaign.start_date)}`
      : null;

  return (
    <div className="flex items-center justify-between px-6 py-4 hover:bg-secondary/50 transition-colors gap-4">
      {/* ── Left: name + badges ─────────────────────────────────────────── */}
      <div className="flex items-center gap-3 min-w-0">
        <span className="text-sm font-medium text-foreground truncate">{campaign.name}</span>

        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", badge.style)}>
          {badge.label}
        </span>

        {dateRange && (
          <span className="hidden sm:block text-xs text-muted-foreground shrink-0">{dateRange}</span>
        )}
      </div>

      {/* ── Right: state-aware actions ───────────────────────────────────── */}
      <div className="flex items-center gap-2 shrink-0">
        {isArchived || isLocked ? (
          /* Archived / Locked — read-only view only */
          <Button variant="outline" size="sm" nativeButton={false}
            render={<Link href={`/campaigns/${campaign.id}`}>View Tracker</Link>}
          />
        ) : isGenerated ? (
          /* Generated → primary is Work Tracker, secondary is Configure */
          <>
            <Button variant="outline" size="sm" nativeButton={false}
              render={<Link href={`/campaign-builder/${campaign.id}`}>Edit Structure</Link>}
            />
            <Button size="sm" nativeButton={false}
              render={<Link href={`/campaigns/${campaign.id}`}>Work Tracker</Link>}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            />
          </>
        ) : (
          /* Draft — primary is Configure Structure */
          <Button size="sm" nativeButton={false}
            render={<Link href={`/campaign-builder/${campaign.id}`}>Configure Structure</Link>}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          />
        )}
      </div>
    </div>
  );
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", {
    month: "short",
    year: "numeric",
  });
}
