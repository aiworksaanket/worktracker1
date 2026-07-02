"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  applyStructureToRegions,
  buildApplyStructurePreview,
  buildTacticCopyOptions,
  canApplyStructure,
  destinationRegionGroups,
  allDestinationRegionNames,
  type ApplyMode,
  type ApplyStructureInput,
  type RegionStructureState,
} from "@/lib/apply-structure";
import type { Tactic } from "@/types/database";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  typeName: string;
  sourceRegionName: string | null;
  regions: RegionStructureState[];
  allTactics: Tactic[];
  onApply: (regions: RegionStructureState[]) => void;
};

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
      {children}
    </h3>
  );
}

export function ApplyStructureDialog({
  open,
  onOpenChange,
  typeName,
  sourceRegionName,
  regions,
  allTactics,
  onApply,
}: Props) {
  const sourceRegion = regions.find((r) => r.region_name === sourceRegionName) ?? null;

  const tacticOptions = useMemo(
    () => buildTacticCopyOptions(allTactics),
    [allTactics]
  );

  const destGroups = useMemo(
    () =>
      sourceRegionName
        ? destinationRegionGroups(regions, sourceRegionName)
        : [],
    [regions, sourceRegionName]
  );

  const allDestNames = useMemo(
    () =>
      sourceRegionName
        ? allDestinationRegionNames(regions, sourceRegionName)
        : [],
    [regions, sourceRegionName]
  );

  const [selectedTacticKeys, setSelectedTacticKeys] = useState<Set<string>>(
    () => new Set()
  );
  const [selectedDestinations, setSelectedDestinations] = useState<Set<string>>(
    () => new Set()
  );
  const [copyLanguages, setCopyLanguages] = useState(true);
  const [copyNameplates, setCopyNameplates] = useState(true);
  const [mode, setMode] = useState<ApplyMode>("merge");

  useEffect(() => {
    if (!open || !sourceRegionName) return;
    setSelectedTacticKeys(new Set(tacticOptions.map((o) => o.key)));
    setSelectedDestinations(new Set(allDestNames));
    setCopyLanguages(true);
    setCopyNameplates(true);
    setMode("merge");
  }, [open, sourceRegionName, tacticOptions, allDestNames]);

  const input: ApplyStructureInput = {
    sourceRegionName: sourceRegionName ?? "",
    destinationRegionNames: [...selectedDestinations],
    tacticKeys: [...selectedTacticKeys],
    copyLanguages,
    copyNameplates,
    mode,
  };

  const preview =
    sourceRegionName && sourceRegion
      ? buildApplyStructurePreview(regions, typeName, tacticOptions, input)
      : null;

  const applyEnabled = canApplyStructure(input);

  function handleApply() {
    if (!sourceRegionName || !applyEnabled) return;
    const next = applyStructureToRegions(regions, input);
    onApply(next);
    onOpenChange(false);
  }

  const sourceLabel = sourceRegion
    ? sourceRegion.parent_region_name
      ? `${sourceRegion.parent_region_name} → ${sourceRegion.region_name}`
      : `${typeName} → ${sourceRegion.region_name}`
    : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!top-[4vh] !left-1/2 !flex !max-h-[92dvh] !w-[calc(100%-2rem)] !max-w-md !-translate-x-1/2 !translate-y-0 flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="shrink-0 border-b border-border px-4 py-3">
          <DialogTitle className="text-sm font-bold">Apply structure</DialogTitle>
          <DialogDescription className="text-xs">
            Copy languages and nameplates to other sub regions. Save when done.
          </DialogDescription>
        </DialogHeader>

        {sourceRegion && (
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <div className="flex flex-col gap-3">
              {/* Source */}
              <section className="flex flex-col gap-1.5">
                <SectionLabel>Source Region</SectionLabel>
                <div className="rounded-md border border-border bg-muted/30 px-3 py-1.5 text-xs font-semibold text-foreground">
                  {sourceLabel}
                </div>
              </section>

              {/* Copy from tactics */}
              <section className="flex flex-col gap-1.5">
                <SectionLabel>Copy From Tactics</SectionLabel>
                <div className="grid grid-cols-1 gap-1.5 rounded-md border border-border p-2.5 sm:grid-cols-2">
                  {tacticOptions.map((opt) => (
                    <label
                      key={opt.key}
                      className="flex cursor-pointer items-center gap-2 text-xs"
                    >
                      <Checkbox
                        checked={selectedTacticKeys.has(opt.key)}
                        onCheckedChange={(checked) => {
                          setSelectedTacticKeys((prev) => {
                            const next = new Set(prev);
                            if (checked === true) next.add(opt.key);
                            else next.delete(opt.key);
                            return next;
                          });
                        }}
                        disabled={!copyNameplates}
                      />
                      <span
                        className={cn(
                          "leading-tight",
                          !copyNameplates && "text-muted-foreground"
                        )}
                      >
                        {opt.label}
                      </span>
                    </label>
                  ))}
                </div>
              </section>

              {/* Destinations */}
              <section className="flex flex-col gap-1.5">
                <SectionLabel>Destination</SectionLabel>
                <div className="max-h-36 overflow-y-auto rounded-md border border-border p-2.5">
                  {destGroups.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No other sub regions available.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      {destGroups.map((group, idx) => (
                        <div key={group.parent ?? "__"}>
                          {idx > 0 && (
                            <div className="mb-2.5 border-t border-border" />
                          )}
                          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70">
                            {group.label}
                          </p>
                          <div className="flex flex-col gap-1.5">
                            {group.regions.map((r) => (
                              <label
                                key={r.region_name}
                                className="flex cursor-pointer items-center gap-2 text-xs"
                              >
                                <Checkbox
                                  checked={selectedDestinations.has(r.region_name)}
                                  onCheckedChange={(checked) => {
                                    setSelectedDestinations((prev) => {
                                      const next = new Set(prev);
                                      if (checked === true) next.add(r.region_name);
                                      else next.delete(r.region_name);
                                      return next;
                                    });
                                  }}
                                />
                                <span>{r.region_name}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Copy options + mode */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <section className="flex flex-col gap-1.5">
                  <SectionLabel>Copy Options</SectionLabel>
                  <div className="flex flex-col gap-1.5 rounded-md border border-border p-2.5">
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <Checkbox
                        checked={copyLanguages}
                        onCheckedChange={(v) => setCopyLanguages(v === true)}
                      />
                      Languages
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <Checkbox
                        checked={copyNameplates}
                        onCheckedChange={(v) => setCopyNameplates(v === true)}
                      />
                      Nameplates
                    </label>
                  </div>
                </section>

                <section className="flex flex-col gap-1.5">
                  <SectionLabel>Apply Mode</SectionLabel>
                  <div className="flex gap-1.5">
                    {(["merge", "replace"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={cn(
                          "flex-1 rounded px-4 py-1.5 text-sm font-semibold capitalize transition-colors",
                          mode === m
                            ? "border-primary bg-primary/5 text-primary"
                            : "border border-border text-muted-foreground hover:bg-muted"
                        )}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </section>
              </div>

              {/* Preview */}
              {preview && (
                <section className="flex flex-col gap-1.5">
                  <SectionLabel>Preview</SectionLabel>
                  <div className="rounded-md border border-border bg-muted/20 p-3 text-xs">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Source
                      </span>
                      <span className="font-semibold">{preview.sourceLabel}</span>
                      {preview.tacticSummaries.slice(0, 2).map((t) => (
                        <span key={t.label} className="text-[11px] text-muted-foreground">
                          {t.label}: {t.nameplateCount} NP
                          {preview.copyLanguages && ` · ${t.languageCount} langs`}
                        </span>
                      ))}
                      {preview.copyLanguages && (
                        <span className="text-[11px] text-muted-foreground">
                          {preview.languageCount} languages
                        </span>
                      )}
                    </div>

                    <div className="my-2 flex justify-center text-muted-foreground">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </div>

                    <div className="flex flex-col gap-0.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Destination
                        {preview.destinationLabels.length > 1
                          ? ` (${preview.destinationLabels.length})`
                          : ""}
                      </span>
                      <span className="font-semibold leading-snug">
                        {preview.destinationLabels.slice(0, 3).join(", ")}
                        {preview.destinationLabels.length > 3 &&
                          ` +${preview.destinationLabels.length - 3} more`}
                      </span>
                    </div>

                    <div className="mt-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
                      <span className="capitalize">{preview.mode}</span>
                      {" · "}
                      {preview.copyLanguages ? "Languages ✓" : "Languages —"}
                      {" · "}
                      {preview.copyNameplates ? "Nameplates ✓" : "Nameplates —"}
                    </div>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="!mx-0 !mb-0 shrink-0 border-t border-border bg-muted/30 px-4 py-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="button" size="sm" onClick={handleApply} disabled={!applyEnabled}>
            Apply
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
