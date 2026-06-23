"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CampaignSelector } from "@/components/campaign-selector";
import type { Campaign } from "@/types/database";

/** Version 1 only supports P&S; the type is hidden from users. */
const CAMPAIGN_TYPE = "P&S";

/**
 * Create-campaign form (Client Component).
 *
 * Version 1 only supports "create by copying an existing campaign", so a
 * source campaign is required. For now we ONLY insert the campaign row —
 * structure copying (tactics/regions/etc.) is deferred until tracker tables
 * exist. Statuses, history, and live dates are intentionally not copied.
 *
 * Reusable: the parent controls visibility and passes an `onSuccess` callback
 * (e.g. to close the modal). Real copy logic will be added here later.
 */
export function CampaignForm({
  campaigns,
  onSuccess,
}: {
  campaigns: Campaign[];
  onSuccess?: () => void;
}) {
  const router = useRouter();
  const hasCampaigns = campaigns.length > 0;

  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [copyFromId, setCopyFromId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (hasCampaigns && !copyFromId) {
      setError("Select a campaign to copy from.");
      return;
    }

    setLoading(true);
    const supabase = createClient();

    // 1. Insert campaign row. Use .select().single() to get the new id back.
    // New campaigns always start as 'active'. Statuses, history, and live dates
    // are intentionally NOT copied.
    const { data: newCampaign, error: insertError } = await supabase
      .from("campaigns")
      .insert({
        name: name.trim(),
        campaign_type: CAMPAIGN_TYPE,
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
    if (hasCampaigns && copyFromId) {
    const { data: sourceStructures } = await supabase
      .from("campaign_structures")
      .select("*")
      .eq("campaign_id", copyFromId);

    if (sourceStructures && sourceStructures.length > 0) {
      // 3. Batch-insert new structures under the new campaign.
      const { data: newStructures, error: structureError } = await supabase
        .from("campaign_structures")
        .insert(
          sourceStructures.map((s) => ({
            campaign_id: newCampaign.id,
            tactic_id: s.tactic_id,
            region_name: s.region_name,
          }))
        )
        .select();

      if (structureError) {
        setError(`Structure copy failed: ${structureError.message}`);
        setLoading(false);
        return;
      }

      if (newStructures && newStructures.length > 0) {
        // Build source-id → new-id mapping keyed on (tactic_id, region_name),
        // which is unique per campaign per the DB constraint.
        const idMapping = new Map<string, string>();
        for (const src of sourceStructures) {
          const ns = newStructures.find(
            (n) =>
              n.tactic_id === src.tactic_id && n.region_name === src.region_name
          );
          if (ns) idMapping.set(src.id, ns.id);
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
    } // end hasCampaigns && copyFromId

    setLoading(false);
    onSuccess?.();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Campaign Name</Label>
        <Input
          id="name"
          required
          placeholder="P&S July 2026"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>

      {hasCampaigns ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="copy-from">Copy From Campaign</Label>
          <CampaignSelector
            campaigns={campaigns}
            value={copyFromId}
            onChange={setCopyFromId}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          No existing campaigns found. This campaign will be created from
          scratch.
        </p>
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
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={loading || (hasCampaigns && !copyFromId)}>
        {loading ? "Creating..." : "Create"}
      </Button>
    </form>
  );
}
