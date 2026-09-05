"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveCampaignReportingStream } from "@/app/(protected)/campaigns/actions";
import type { CampaignReportingStreamConfig } from "@/lib/campaign-reporting-streams";
import type { Language, Nameplate, Tactic } from "@/types/database";

type RegionOption = { name: string; parent?: string | null };

const FESTIVE_NAME_ID = "festive-stream-name";
const FESTIVE_ERROR_ID = "festive-stream-error";

export function BuilderFestiveAdsSection({
  campaignId,
  isAdmin,
  initial,
  languages,
  regions,
  tactics,
  nameplates,
}: {
  campaignId: string;
  isAdmin: boolean;
  initial: CampaignReportingStreamConfig;
  languages: Language[];
  regions: RegionOption[];
  tactics: Tactic[];
  nameplates: Nameplate[];
}) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [name, setName] = useState(initial.name);
  const [languageIds, setLanguageIds] = useState<Set<string>>(
    () => new Set(initial.languageIds)
  );
  const [regionNames, setRegionNames] = useState<Set<string>>(
    () => new Set(initial.regionNames)
  );
  const [tacticIds, setTacticIds] = useState<Set<string>>(
    () => new Set(initial.tacticIds)
  );
  const [nameplateIds, setNameplateIds] = useState<Set<string>>(
    () => new Set(initial.nameplateIds)
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function toggle(set: Set<string>, id: string, checked: boolean): Set<string> {
    const next = new Set(set);
    if (checked) next.add(id);
    else next.delete(id);
    return next;
  }

  function handleSave() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await saveCampaignReportingStream({
        campaignId,
        enabled,
        name,
        languageIds: [...languageIds],
        regionNames: [...regionNames],
        tacticIds: [...tacticIds],
        nameplateIds: [...nameplateIds],
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-6 py-6">
      <div className="flex max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Label className="flex items-center gap-2 font-normal">
              <Checkbox
                checked={enabled}
                disabled={!isAdmin || isPending}
                onCheckedChange={(value) => setEnabled(value === true)}
              />
              <span className="text-sm font-semibold text-foreground">
                Festive / Cultural Ads
              </span>
            </Label>
            <p className="text-xs text-muted-foreground">
              Reporting only. Does not create Tracker items or change the Regular
              campaign structure.
            </p>
          </div>
          {isAdmin ? (
            <div className="flex items-center gap-2">
              {saved ? (
                <span className="text-xs text-muted-foreground">✓ Saved</span>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isPending}
                aria-busy={isPending}
                onClick={handleSave}
              >
                {isPending ? "Saving…" : "Save Festive / Cultural"}
              </Button>
            </div>
          ) : null}
        </div>

        {enabled ? (
          <div className="flex flex-col gap-6">
            <div className="flex max-w-md flex-col gap-2">
              <Label
                htmlFor={FESTIVE_NAME_ID}
                className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground"
              >
                Festive / Cultural Name
              </Label>
              <Input
                id={FESTIVE_NAME_ID}
                value={name}
                disabled={!isAdmin || isPending}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter the reporting stream name"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? FESTIVE_ERROR_ID : undefined}
              />
            </div>

            <CheckboxGroup
              label="Languages"
              hint="Required. Only selected languages are reported as Festive / Cultural."
              items={languages.map((l) => ({ id: l.id, label: l.code }))}
              selected={languageIds}
              disabled={!isAdmin || isPending}
              onToggle={(id, checked) =>
                setLanguageIds((prev) => toggle(prev, id, checked))
              }
            />
            <CheckboxGroup
              label="Regions / Sub-regions"
              hint="Leave empty to include all regions."
              items={regions.map((r) => ({
                id: r.name,
                label: r.parent ? `${r.parent} / ${r.name}` : r.name,
              }))}
              selected={regionNames}
              disabled={!isAdmin || isPending}
              onToggle={(id, checked) =>
                setRegionNames((prev) => toggle(prev, id, checked))
              }
            />
            <CheckboxGroup
              label="Tactics"
              hint="Leave empty to include all tactics."
              items={tactics.map((t) => ({ id: t.id, label: t.name }))}
              selected={tacticIds}
              disabled={!isAdmin || isPending}
              onToggle={(id, checked) =>
                setTacticIds((prev) => toggle(prev, id, checked))
              }
            />
            <CheckboxGroup
              label="Nameplates"
              hint="Leave empty to include all nameplates."
              items={nameplates.map((n) => ({ id: n.id, label: n.name }))}
              selected={nameplateIds}
              disabled={!isAdmin || isPending}
              onToggle={(id, checked) =>
                setNameplateIds((prev) => toggle(prev, id, checked))
              }
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Enable Festive / Cultural Ads to configure the reporting name,
            languages, and optional region, tactic, and nameplate scope.
          </p>
        )}

        {error ? (
          <p
            id={FESTIVE_ERROR_ID}
            role="alert"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

function CheckboxGroup({
  label,
  hint,
  items,
  selected,
  disabled,
  onToggle,
}: {
  label: string;
  hint: string;
  items: { id: string; label: string }[];
  selected: Set<string>;
  disabled: boolean;
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-2">
        {items.map((item) => {
          const inputId = `${label}-${item.id}`;
          return (
            <Label
              key={item.id}
              htmlFor={inputId}
              className="flex min-h-11 cursor-pointer items-center gap-2 font-normal"
            >
              <Checkbox
                id={inputId}
                checked={selected.has(item.id)}
                disabled={disabled}
                onCheckedChange={(value) => onToggle(item.id, value === true)}
              />
              <span className="text-sm">{item.label}</span>
            </Label>
          );
        })}
      </div>
    </div>
  );
}
