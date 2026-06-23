"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import type { CampaignStatus } from "@/types/database";

const STATUS_LABELS: Record<CampaignStatus, string> = {
  active: "Active",
  locked: "Locked",
  archived: "Archived",
};

/**
 * Admin-only dropdown that changes a campaign's status.
 * Calls router.refresh() after a successful update so the page re-fetches
 * the new status and propagates it down to the tracker board.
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
    setSaving(true);
    const supabase = createClient();
    await supabase
      .from("campaigns")
      .update({ status: next })
      .eq("id", campaignId);
    setStatus(next);
    setSaving(false);
    router.refresh();
  }

  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">Status:</span>
      <select
        value={status}
        onChange={(e) => handleChange(e.target.value as CampaignStatus)}
        disabled={saving}
        className="rounded-md border bg-background px-2 py-1 text-sm disabled:opacity-50 cursor-pointer"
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
  );
}
