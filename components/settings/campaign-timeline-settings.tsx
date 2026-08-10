"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  setCampaignIncludeEvergreen,
  setCampaignIncludeTacticSummary,
} from "@/app/(protected)/settings/actions";
import { campaignTypeNavLabel } from "@/lib/campaign-type-label";
import { cn } from "@/lib/utils";
import type { CampaignTimelineSettingsGroup } from "@/lib/timeline/settings-types";

type Props = {
  groups: CampaignTimelineSettingsGroup[];
};

type PendingToggle = {
  campaignId: string;
  field: "tactic_summary" | "evergreen";
};

/** Campaign Timeline settings — per-campaign Tactic Summary + Evergreen toggles. */
export function CampaignTimelineSettings({ groups: initialGroups }: Props) {
  const [groups, setGroups] = useState(initialGroups);
  const [pending, setPending] = useState<PendingToggle | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setGroups(initialGroups);
  }, [initialGroups]);

  function toggleTacticSummary(
    campaignId: string,
    campaignName: string,
    next: boolean
  ) {
    setPending({ campaignId, field: "tactic_summary" });
    startTransition(async () => {
      const result = await setCampaignIncludeTacticSummary(campaignId, next);
      setPending(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setGroups((prev) =>
        prev.map((group) => ({
          ...group,
          campaigns: group.campaigns.map((c) =>
            c.id === campaignId ? { ...c, include_tactic_summary: next } : c
          ),
        }))
      );
      toast.success(
        next
          ? `${campaignName}: Tactic Summary will be included on the next Generate`
          : `${campaignName}: Tactic Summary will be omitted on the next Generate`
      );
    });
  }

  function toggleEvergreen(
    campaignId: string,
    campaignName: string,
    next: boolean
  ) {
    setPending({ campaignId, field: "evergreen" });
    startTransition(async () => {
      const result = await setCampaignIncludeEvergreen(campaignId, next);
      setPending(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setGroups((prev) =>
        prev.map((group) => ({
          ...group,
          campaigns: group.campaigns.map((c) =>
            c.id === campaignId ? { ...c, include_evergreen: next } : c
          ),
        }))
      );
      toast.success(
        next
          ? `${campaignName}: Evergreen will be included on the next Generate`
          : `${campaignName}: Evergreen will be omitted on the next Generate`
      );
    });
  }

  const totalCampaigns = groups.reduce((n, g) => n + g.campaigns.length, 0);

  if (totalCampaigns === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No campaigns exist yet. Create a campaign in Campaign Builder first.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group) => (
        <div
          key={group.campaignType}
          className="overflow-hidden rounded-lg border border-border bg-card"
        >
          <div className="border-b border-border bg-muted/40 px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground">
              {campaignTypeNavLabel(group.campaignType)}
            </p>
          </div>
          <div className="grid grid-cols-[1fr_auto_auto] gap-4 border-b border-border bg-muted/20 px-4 py-2 text-xs font-semibold tracking-wide text-muted-foreground">
            <span>Campaign</span>
            <span className="w-28 text-right">Tactic Summary</span>
            <span className="w-28 text-right">Evergreen</span>
          </div>
          <ul className="divide-y divide-border">
            {group.campaigns.map((campaign) => {
              const summaryBusy =
                isPending &&
                pending?.campaignId === campaign.id &&
                pending.field === "tactic_summary";
              const evergreenBusy =
                isPending &&
                pending?.campaignId === campaign.id &&
                pending.field === "evergreen";

              return (
                <li
                  key={campaign.id}
                  className="grid grid-cols-[1fr_auto_auto] items-start gap-4 px-4 py-3.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {campaign.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Optional sections on Generate for this campaign only.
                      Does not change an open preview until Generate is clicked
                      again.
                    </p>
                  </div>
                  <ToggleSwitch
                    busy={summaryBusy}
                    checked={campaign.include_tactic_summary}
                    label={`Include Tactic Summary for ${campaign.name}`}
                    onToggle={() =>
                      toggleTacticSummary(
                        campaign.id,
                        campaign.name,
                        !campaign.include_tactic_summary
                      )
                    }
                  />
                  <ToggleSwitch
                    busy={evergreenBusy}
                    checked={campaign.include_evergreen}
                    label={`Include Evergreen Timeline for ${campaign.name}`}
                    onToggle={() =>
                      toggleEvergreen(
                        campaign.id,
                        campaign.name,
                        !campaign.include_evergreen
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function ToggleSwitch({
  checked,
  busy,
  label,
  onToggle,
}: {
  checked: boolean;
  busy: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={busy}
      onClick={onToggle}
      className={cn(
        "inline-flex h-8 w-28 items-center justify-center rounded-md text-xs font-bold tracking-wide transition-colors",
        checked
          ? "bg-primary text-primary-foreground"
          : "bg-muted text-muted-foreground",
        busy && "opacity-60"
      )}
    >
      {busy ? "…" : checked ? "ON" : "OFF"}
    </button>
  );
}
