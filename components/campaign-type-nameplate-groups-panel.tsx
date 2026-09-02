"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { setCampaignTypeNameplateGroups } from "@/app/(protected)/campaign-types/actions";
import { GroupMembershipChecklist } from "@/components/group-membership-checklist";
import { Button } from "@/components/ui/button";
import type { NameplateGroupView } from "@/lib/nameplate-groups";

/**
 * Admin control: which nameplate groups this campaign type offers in Builder.
 * Changing the association does not rewrite existing campaigns.
 */
export function CampaignTypeNameplateGroupsPanel({
  campaignTypeId,
  allGroups,
  selectedGroupIds,
  isAdmin,
}: {
  campaignTypeId: string;
  allGroups: NameplateGroupView[];
  selectedGroupIds: string[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [ids, setIds] = useState<Set<string>>(() => new Set(selectedGroupIds));
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const dirty =
    ids.size !== selectedGroupIds.length ||
    selectedGroupIds.some((id) => !ids.has(id));

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await setCampaignTypeNameplateGroups(
        campaignTypeId,
        Array.from(ids)
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Nameplate Groups
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Controls which nameplates appear in Campaign Builder for this type.
            Existing campaigns are not changed. If none are selected, Builder
            still shows every nameplate group (plus Unassigned). Saving groups
            here limits Builder to those groups only.
          </p>
        </div>
        {isAdmin ? (
          <Button
            type="button"
            size="sm"
            disabled={!dirty || isPending}
            onClick={handleSave}
          >
            {isPending ? "Saving…" : "Save groups"}
          </Button>
        ) : null}
      </div>
      <div className="mt-3">
        {allGroups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No nameplate groups yet. Create them on the Nameplates page.
          </p>
        ) : (
          <GroupMembershipChecklist
            groups={allGroups}
            selectedIds={ids}
            disabled={!isAdmin || isPending}
            onToggle={(id, checked) => {
              setIds((prev) => {
                const next = new Set(prev);
                if (checked) next.add(id);
                else next.delete(id);
                return next;
              });
            }}
          />
        )}
      </div>
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  );
}
