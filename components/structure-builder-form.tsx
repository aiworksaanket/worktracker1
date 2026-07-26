"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { toUserFacingDbError } from "@/lib/errors/map-db-error";
import { DEFAULT_VARIANT } from "@/lib/variants";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Language, Nameplate, Tactic } from "@/types/database";

const REGIONS = ["OTDA", "MTDA", "SSM"] as const;
type Region = (typeof REGIONS)[number];

type Props = {
  campaignId: string;
  tactics: Tactic[];
  languages: Language[];
  nameplates: Nameplate[];
};

export function StructureBuilderForm({
  campaignId,
  tactics,
  languages,
  nameplates,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [tacticId, setTacticId] = useState<string | null>(null);
  const [region, setRegion] = useState<Region | null>(null);
  const [selectedLangs, setSelectedLangs] = useState<Set<string>>(new Set());
  const [selectedNps, setSelectedNps] = useState<Set<string>>(new Set());
  const [formError, setFormError] = useState<string | null>(null);

  function toggleLang(id: string, checked: boolean) {
    setSelectedLangs((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleNp(id: string, checked: boolean) {
    setSelectedNps((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    if (!tacticId) return setFormError("Please select a tactic.");
    if (!region) return setFormError("Please select a region.");
    if (selectedLangs.size === 0) return setFormError("Select at least one language.");
    if (selectedNps.size === 0) return setFormError("Select at least one nameplate.");

    const supabase = createClient();

    const { data: structure, error: structureError } = await supabase
      .from("campaign_structures")
      .insert({
        campaign_id: campaignId,
        tactic_id: tacticId,
        region_name: region,
        variant: DEFAULT_VARIANT,
      })
      .select()
      .single();

    if (structureError) {
      if (structureError.code === "23505") {
        setFormError(
          "This tactic + region + variant combination already exists for this campaign."
        );
      } else {
        setFormError(toUserFacingDbError(structureError, "Failed to save structure."));
      }
      return;
    }

    const langRows = Array.from(selectedLangs).map((lid) => ({
      campaign_structure_id: structure.id,
      language_id: lid,
    }));
    const { error: langError } = await supabase
      .from("campaign_structure_languages")
      .insert(langRows);

    if (langError) {
      setFormError(toUserFacingDbError(langError, "Failed to save languages."));
      return;
    }

    const npRows = Array.from(selectedNps).map((nid) => ({
      campaign_structure_id: structure.id,
      nameplate_id: nid,
    }));
    const { error: npError } = await supabase
      .from("campaign_structure_nameplates")
      .insert(npRows);

    if (npError) {
      setFormError(toUserFacingDbError(npError, "Failed to save nameplates."));
      return;
    }

    // Insert tracker items — one per (structure, nameplate, language) pair.
    // Scoped to this structure so each Region + Tactic has independent state.
    const trackerRows = Array.from(selectedNps).flatMap((npId) =>
      Array.from(selectedLangs).map((langId) => ({
        campaign_structure_id: structure.id,
        campaign_id: campaignId,
        nameplate_id: npId,
        language_id: langId,
        status: "pending" as const,
      }))
    );

    if (trackerRows.length > 0) {
      const { error: trackerError } = await supabase
        .from("campaign_tracker_items")
        .upsert(trackerRows, {
          onConflict: "campaign_structure_id,nameplate_id,language_id",
          ignoreDuplicates: true,
        });
      if (trackerError) {
        setFormError(toUserFacingDbError(trackerError, "Failed to initialize tracker items."));
        return;
      }
    }

    setTacticId(null);
    setRegion(null);
    setSelectedLangs(new Set());
    setSelectedNps(new Set());

    startTransition(() => router.refresh());
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {/* Tactic */}
      <div className="flex flex-col gap-2">
        <Label>Tactic</Label>
        <Select value={tacticId} onValueChange={setTacticId}>
          <SelectTrigger className="w-56">
            <SelectValue placeholder="Select tactic…" />
          </SelectTrigger>
          <SelectContent>
            {tactics.map((t) => (
              <SelectItem key={t.id} value={t.id}>
                {t.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Region */}
      <div className="flex flex-col gap-2">
        <Label>Region</Label>
        <Select value={region} onValueChange={(v) => setRegion(v as Region)}>
          <SelectTrigger className="w-56">
            <SelectValue placeholder="Select region…" />
          </SelectTrigger>
          <SelectContent>
            {REGIONS.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Languages */}
      <div className="flex flex-col gap-2">
        <Label>Languages</Label>
        {languages.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active languages in the library.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {languages.map((lang) => (
              <div key={lang.id} className="flex items-center gap-2">
                <Checkbox
                  id={`lang-${lang.id}`}
                  checked={selectedLangs.has(lang.id)}
                  onCheckedChange={(checked) => toggleLang(lang.id, checked)}
                />
                <label
                  htmlFor={`lang-${lang.id}`}
                  className="cursor-pointer text-sm select-none"
                >
                  {lang.code}
                </label>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Nameplates */}
      <div className="flex flex-col gap-2">
        <Label>Nameplates</Label>
        {nameplates.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active nameplates in the library.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {nameplates.map((np) => (
              <div key={np.id} className="flex items-center gap-2">
                <Checkbox
                  id={`np-${np.id}`}
                  checked={selectedNps.has(np.id)}
                  onCheckedChange={(checked) => toggleNp(np.id, checked)}
                />
                <label
                  htmlFor={`np-${np.id}`}
                  className="cursor-pointer text-sm select-none"
                >
                  {np.name}
                </label>
              </div>
            ))}
          </div>
        )}
      </div>

      {formError && (
        <p className="text-sm text-destructive">{formError}</p>
      )}

      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Add Structure"}
        </Button>
      </div>
    </form>
  );
}
