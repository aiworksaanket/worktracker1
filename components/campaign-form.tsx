"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { createCampaignType } from "@/app/(protected)/campaign-types/actions";
import { seedEmptyCampaignTypeTemplateFromSource } from "@/lib/copy-campaign-type-template";
import { structureConfigKey } from "@/lib/region-structure-cleanup";
import { DEFAULT_VARIANT } from "@/lib/variants";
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
    const supabase = createClient();

    // 1. Insert campaign row.
    const { data: newCampaign, error: insertError } = await supabase
      .from("campaigns")
      .insert({
        name: name.trim(),
        campaign_type: resolvedType,
        start_date: startDate || null,
        end_date: endDate || null,
        status: "active",
        copied_from_campaign_id: copyFromId,
      })
      .select()
      .single();

    if (insertError) {
      // 23505 = unique_violation on the campaigns.name unique constraint.
      if (insertError.code === "23505") {
        setError("A campaign with this name already exists.");
      } else {
        setError(insertError.message);
      }
      setLoading(false);
      return;
    }

    // 2. Copy structures only when there is a source campaign.
    if (copyFromId) {
      const { data: sourceStructures } = await supabase
        .from("campaign_structures")
        .select("*")
        .eq("campaign_id", copyFromId);

      if (sourceStructures && sourceStructures.length > 0) {
      // 3. Batch-insert new structures under the new campaign.
      // Preserve every structure-defining field (including variant).
      const { data: newStructures, error: structureError } = await supabase
        .from("campaign_structures")
        .insert(
          sourceStructures.map((s) => ({
            campaign_id: newCampaign.id,
            tactic_id: s.tactic_id,
            region_name: s.region_name,
            variant: s.variant?.trim() || DEFAULT_VARIANT,
          }))
        )
        .select();

      if (structureError) {
        setError(`Structure copy failed: ${structureError.message}`);
        setLoading(false);
        return;
      }

      if (newStructures && newStructures.length > 0) {
        // Map source → new structure by (region, tactic, variant).
        const idMapping = new Map<string, string>();
        const newByKey = new Map(
          newStructures.map((n) => [
            structureConfigKey(n.region_name, n.tactic_id, n.variant),
            n.id,
          ])
        );
        for (const src of sourceStructures) {
          const newId = newByKey.get(
            structureConfigKey(src.region_name, src.tactic_id, src.variant)
          );
          if (newId) idMapping.set(src.id, newId);
        }

        const sourceIds = sourceStructures.map((s) => s.id);

        // 4. Fetch source languages and nameplates in parallel.
        const [{ data: sourceLangs }, { data: sourceNps }] = await Promise.all([
          supabase
            .from("campaign_structure_languages")
            .select("*")
            .in("campaign_structure_id", sourceIds),
          supabase
            .from("campaign_structure_nameplates")
            .select("*")
            .in("campaign_structure_id", sourceIds),
        ]);

        // 5. Batch-insert new language relationships.
        const newLangRows = (sourceLangs ?? []).flatMap((sl) => {
          const newId = idMapping.get(sl.campaign_structure_id);
          return newId
            ? [{ campaign_structure_id: newId, language_id: sl.language_id }]
            : [];
        });

        if (newLangRows.length > 0) {
          const { error: langError } = await supabase
            .from("campaign_structure_languages")
            .insert(newLangRows);
          if (langError) {
            setError(`Language copy failed: ${langError.message}`);
            setLoading(false);
            return;
          }
        }

        // 6. Batch-insert new nameplate relationships.
        const newNpRows = (sourceNps ?? []).flatMap((sn) => {
          const newId = idMapping.get(sn.campaign_structure_id);
          return newId
            ? [{ campaign_structure_id: newId, nameplate_id: sn.nameplate_id }]
            : [];
        });

        if (newNpRows.length > 0) {
          const { error: npError } = await supabase
            .from("campaign_structure_nameplates")
            .insert(newNpRows);
          if (npError) {
            setError(`Nameplate copy failed: ${npError.message}`);
            setLoading(false);
            return;
          }
        }

        // 7. Build tracker items — one per (structure, nameplate, language).
        // Each structure owns its own independent set of items; no deduplication.
        const trackerRows: {
          campaign_structure_id: string;
          campaign_id: string;
          nameplate_id: string;
          language_id: string;
          status: "pending";
        }[] = [];

        for (const npRow of newNpRows) {
          const langsForStructure = newLangRows.filter(
            (lr) => lr.campaign_structure_id === npRow.campaign_structure_id
          );
          for (const lr of langsForStructure) {
            trackerRows.push({
              campaign_structure_id: npRow.campaign_structure_id,
              campaign_id: newCampaign.id,
              nameplate_id: npRow.nameplate_id,
              language_id: lr.language_id,
              status: "pending",
            });
          }
        }

        if (trackerRows.length > 0) {
          const { error: trackerError } = await supabase
            .from("campaign_tracker_items")
            .insert(trackerRows);
          if (trackerError) {
            setError(`Tracker initialization failed: ${trackerError.message}`);
            setLoading(false);
            return;
          }
        }
      }
    }

      // Campaign Builder reads the Campaign Type template (campaign_type_regions),
      // not campaign_structures. When copying into a new/empty type, seed that
      // template from the source campaign's type so the builder is not blank.
      console.info("[campaign-type-copy] structures loaded", {
        sourceCampaignId: copyFromId,
        structureCount: sourceStructures?.length ?? 0,
      });
      const templateSeed = await seedEmptyCampaignTypeTemplateFromSource(
        supabase,
        copyFromId,
        resolvedType
      );
      if (!templateSeed.ok) {
        setError(`Template copy failed: ${templateSeed.error}`);
        setLoading(false);
        return;
      }
      console.info("[campaign-type-copy] template seed result", templateSeed);
    } // end copyFromId

    setLoading(false);
    onSuccess?.();
    // Route to the Campaign Workspace (combined template editor + generator).
    navigateWithProgress(`/campaign-builder/${newCampaign.id}`);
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
