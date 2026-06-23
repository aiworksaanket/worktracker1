"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Campaign } from "@/types/database";

/**
 * "Copy From Campaign" dropdown.
 *
 * Lists existing campaigns to copy structure from. Reusable and controlled —
 * the parent owns the selected value. When no campaigns exist the parent
 * should disable creation and show the empty message (handled in the form).
 */
export function CampaignSelector({
  campaigns,
  value,
  onChange,
  disabled,
}: {
  campaigns: Campaign[];
  value: string | null;
  onChange: (campaignId: string | null) => void;
  disabled?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger id="copy-from" className="w-full">
        <SelectValue placeholder="Select a campaign to copy" />
      </SelectTrigger>
      <SelectContent>
        {campaigns.map((campaign) => (
          <SelectItem key={campaign.id} value={campaign.id}>
            {campaign.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
