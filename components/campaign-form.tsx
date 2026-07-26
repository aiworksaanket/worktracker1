"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createCampaign } from "@/app/(protected)/campaigns/actions";
import { createCampaignType } from "@/app/(protected)/campaign-types/actions";
import { useNavigateWithProgress } from "@/components/navigation-pending";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampaignSelector } from "@/components/campaign-selector";
import type { Campaign, CampaignType } from "@/types/database";

/**
 * Create-campaign form (Client Component).
 *
 * Requires a Campaign Type selection. Optionally copies structures from an
 * existing campaign. After creation, routes to the Structure Builder V2.
 * Persistence goes through the validated `createCampaign` Server Action.
 */
export function CampaignForm({
  campaigns,
  campaignTypes,
  onSuccess,
}: {
  campaigns: Campaign[];
  campaignTypes: CampaignType[];
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const navigateWithProgress = useNavigateWithProgress();

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedTypeName, setSelectedTypeName] = useState<string>(
    campaignTypes[0]?.name ?? ""
  );
  const [newTypeName, setNewTypeName] = useState("");
  const [showNewTypeInput, setShowNewTypeInput] = useState(false);
  const [copyFromId, setCopyFromId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  /** The campaign type name that will be used on submit. */
  const resolvedType = showNewTypeInput
    ? newTypeName.trim().toUpperCase()
    : selectedTypeName;

  async function handleCreateNewType() {
    const trimmed = newTypeName.trim().toUpperCase();
    if (!trimmed) return setError("Campaign type name is required.");
    setError(null);
    const result = await createCampaignType(trimmed);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSelectedTypeName(trimmed);
    setShowNewTypeInput(false);
    setNewTypeName("");
    router.refresh();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!resolvedType) {
      setError("Select or create a campaign type.");
      return;
    }

    if (startDate && endDate && endDate < startDate) {
      setError("End date must be on or after the start date.");
      return;
    }

    setLoading(true);
    const result = await createCampaign({
      name: name.trim(),
      campaignType: resolvedType,
      startDate: startDate || null,
      endDate: endDate || null,
      copyFromCampaignId: copyFromId,
    });

    if (!result.ok) {
      setError(result.error);
      setLoading(false);
      return;
    }

    setLoading(false);
    onSuccess?.();
    navigateWithProgress(`/campaign-builder/${result.campaign.id}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Campaign Name</Label>
        <Input
          id="name"
          required
          placeholder="ITTT July 2026"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {/* Campaign Type */}
      <div className="flex flex-col gap-2">
        <Label>Campaign Type</Label>
        {showNewTypeInput ? (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <Input
                autoFocus
                placeholder="ITTT"
                value={newTypeName}
                onChange={(e) => setNewTypeName(e.target.value)}
                className="uppercase"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleCreateNewType}
              >
                Save Type
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => { setShowNewTypeInput(false); setNewTypeName(""); }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <select
              className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-sm"
              value={selectedTypeName}
              onChange={(e) => setSelectedTypeName(e.target.value)}
            >
              {campaignTypes.map((ct) => (
                <option key={ct.id} value={ct.name}>{ct.name}</option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setShowNewTypeInput(true)}
            >
              + New Type
            </Button>
          </div>
        )}
      </div>

      {/* Optional: copy from existing campaign */}
      {campaigns.length > 0 && (
        <div className="flex flex-col gap-2">
          <Label htmlFor="copy-from">
            Copy From Campaign{" "}
            <span className="text-muted-foreground font-normal">(optional)</span>
          </Label>
          <CampaignSelector
            campaigns={campaigns}
            value={copyFromId}
            onChange={setCopyFromId}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="start-date">Start Date</Label>
          <Input
            id="start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="end-date">End Date</Label>
          <Input
            id="end-date"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={loading || !resolvedType}>
        {loading ? "Creating…" : "Create Campaign"}
      </Button>
    </form>
  );
}
