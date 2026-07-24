import Link from "next/link";

import { createClient } from "@/lib/supabase/server";
import { isAdmin as getIsAdmin } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { CreateCampaignModal } from "@/components/create-campaign-modal";
import { CampaignTypeRowActions } from "@/components/campaign-type-row-actions";
import { CampaignRowActions } from "@/components/campaign-row-actions";
import { CreateCampaignTypeForm } from "@/components/create-campaign-type-form";
import type { Campaign, CampaignType } from "@/types/database";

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
    <main className="mx-auto flex w-full max-w-[1100px] flex-col gap-6 px-8 pb-8 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Campaigns</h3>
          <p className="text-xs text-muted-foreground">
            Organize types, configure structure, then open Tracker.
          </p>
        </div>
        {isAdmin && (
          <CreateCampaignModal
            campaigns={campaigns}
            campaignTypes={campaignTypes.filter((t) => t.active)}
          />
        )}
      </div>

        {/* ── Empty state ────────────────────────────────────────────────── */}
        {!hasAnything && (
          <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-muted/20 p-10 text-center">
            <p className="text-sm font-semibold text-foreground">No campaigns yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Create a campaign type to define the template, then create a campaign to
              start tracking work.
            </p>
            {isAdmin && (
              <div className="mt-2 flex items-center gap-2">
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
          <div className="flex flex-col gap-6">
            <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              Other Campaigns
            </span>
            <div className="flex flex-col gap-6">
              {orphanEntries.map(({ typeName, campaigns: oc }) => (
                <div key={typeName} className="overflow-hidden rounded-lg border border-border bg-card">
                  <div className="flex items-center gap-3 border-b border-border px-6 py-5">
                    <h3 className="text-base font-bold text-foreground">{typeName}</h3>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                      Legacy
                    </span>
                  </div>
                  <div className="divide-y divide-border">
                    {oc.map((c) => (
                      <CampaignRow key={c.id} campaign={c} isAdmin={isAdmin} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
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
    <div className="w-full overflow-hidden rounded-lg border border-border bg-card">
      {/* Folder header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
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
          <div className="flex shrink-0 items-center gap-2">
            <CampaignTypeRowActions
              id={group.id}
              name={group.name}
              active={group.active}
              campaignCount={group.campaigns.length}
            />
          </div>
        )}
      </div>

      {/* Campaign rows */}
      {group.campaigns.length === 0 ? (
        <div className="flex flex-col items-center gap-1.5 px-6 py-10 text-center">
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
            <CampaignRow key={c.id} campaign={c} isAdmin={isAdmin} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Campaign Row ────────────────────────────────────────────────────────────

function CampaignRow({
  campaign,
  isAdmin,
}: {
  campaign: EnrichedCampaign;
  isAdmin: boolean;
}) {
  const isGenerated = campaign.structureCount > 0;
  const isArchived  = campaign.status === "archived";
  const isLocked    = campaign.status === "locked";

  // ── Status badge ──────────────────────────────────────────────────────────
  const badge = isArchived
    ? { label: "Archived", style: "border border-border text-muted-foreground" }
    : isLocked
    ? { label: "Inactive", style: "border border-border text-muted-foreground" }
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
    <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 transition-colors hover:bg-secondary/50">
      {/* ── Left: name + badges ─────────────────────────────────────────── */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
        <span className="truncate text-sm font-medium text-foreground">{campaign.name}</span>

        <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide", badge.style)}>
          {badge.label}
        </span>

        {dateRange && (
          <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{dateRange}</span>
        )}
      </div>

      {/* ── Right: state-aware actions ───────────────────────────────────── */}
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
        {isArchived || isLocked ? (
          /* Inactive / Archived — still openable; Inactive stays fully editable */
          <>
            <Button variant="outline" nativeButton={false}
              render={<Link href={`/campaigns/${campaign.id}`}>Open Tracker</Link>}
            />
            {isAdmin && !isArchived && (
              <Button variant="outline" nativeButton={false}
                render={<Link href={`/campaign-builder/${campaign.id}`}>Edit Structure</Link>}
              />
            )}
          </>
        ) : isGenerated ? (
          <Button variant="outline" nativeButton={false}
            render={<Link href={`/campaign-builder/${campaign.id}`}>Edit Structure</Link>}
          />
        ) : (
          /* Draft — primary is Configure Structure */
          <Button nativeButton={false}
            render={<Link href={`/campaign-builder/${campaign.id}`}>Configure Structure</Link>}
          />
        )}
        {isAdmin && (
          <CampaignRowActions id={campaign.id} name={campaign.name} />
        )}
      </div>
    </div>
  );
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  // Noon UTC avoids off-by-one shifts for YYYY-MM-DD values.
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}
