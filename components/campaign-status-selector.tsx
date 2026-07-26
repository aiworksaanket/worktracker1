"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { updateCampaignStatus } from "@/app/(protected)/tracker/actions";
import type { CampaignStatus } from "@/types/database";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";

const STATUS_LABELS: Record<CampaignStatus, string> = {
  active: "Active",
  locked: "Inactive",
  archived: "Archived",
};

/**
 * Admin-only dropdown that changes a campaign's status.
 *
 * - Active → included in Dashboard / Overall Pacing
 * - Inactive (locked) → excluded from aggregations; Tracker stays editable
 * - Archived → excluded; Tracker read-only
 *
 * Calls router.refresh() after a successful update so the page re-fetches
 * the new status and Dashboard picks it up on next load.
 */
export function CampaignStatusSelector({
  campaignId,
  currentStatus,
}: {
  campaignId: string;
  currentStatus: CampaignStatus;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<CampaignStatus>(currentStatus);
  const [saving, setSaving] = useState(false);

  async function handleChange(next: CampaignStatus) {
    if (next === status) return;
    const previous = status;
    setSaving(true);
    setStatus(next);

    const result = await updateCampaignStatus(campaignId, next);
    if (!result.ok) {
      setStatus(previous);
      toast.error(result.error);
      setSaving(false);
      return;
    }

    if (result.status) setStatus(result.status);
    setSaving(false);
    router.refresh();
  }

  const readOnlyHint = isCampaignTrackerReadOnly(status)
    ? "Archived campaigns are read-only in Tracker."
    : status === "locked"
      ? "Inactive campaigns are hidden from Dashboard."
      : null;

  return (
    <div className="flex flex-col items-end gap-0.5">
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground">Status:</span>
        <select
          value={status}
          onChange={(e) => handleChange(e.target.value as CampaignStatus)}
          disabled={saving}
          className="rounded-md border bg-background px-2 py-1 text-sm disabled:opacity-50 cursor-pointer"
          aria-label="Campaign status"
        >
          {(Object.entries(STATUS_LABELS) as [CampaignStatus, string][]).map(
            ([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            )
          )}
        </select>
      </div>
      {readOnlyHint ? (
        <p className="text-[11px] text-muted-foreground">{readOnlyHint}</p>
      ) : null}
    </div>
  );
}
