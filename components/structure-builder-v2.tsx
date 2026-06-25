"use client";

import { useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  type DragEndEvent,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import {
  getTemplate,
  groupRegionsByParent,
  type RegionNode,
} from "@/lib/campaign-templates";
import type { Campaign, Language, Nameplate, Tactic } from "@/types/database";

// ─── Audience constants ───────────────────────────────────────────────────────

const AUDIENCES = [
  "FamilyBuilders",
  "AdventureSeekers",
  "UrbanDaytrippers",
  "AllOwners",
] as const;

const CATEGORIES = ["Display", "Demand Gen", "Social", "YouTube"] as const;

// ─── Internal types ───────────────────────────────────────────────────────────

type NodeConfig = {
  langIds: Set<string>;
  nameplateIds: Set<string>;
};

/** In-memory map: configKey(region, tacticId) → selection state */
type ConfigMap = Map<string, NodeConfig>;

type ExistingStructure = {
  id: string;
  region_name: string;
  tactic_id: string;
  langIds: string[];
  nameplateIds: string[];
};

/** DB-backed template region (overrides in-code template when provided). */
type DbTemplateRegion = {
  region: string;
  parent: string | null;
  defaultLangIds: string[];
};

type Props = {
  campaign: Campaign;
  tactics: Tactic[];
  allLanguages: Language[];
  allNameplates: Nameplate[];
  userRole: "admin" | "team";
  existingStructures: ExistingStructure[];
  /** When provided, uses DB-stored template regions instead of in-code fallback. */
  dbTemplateRegions?: DbTemplateRegion[];
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function nodeKey(region: string, tacticId: string): string {
  return `${region}__${tacticId}`;
}

function buildInitialConfigs(
  campaignType: string,
  tactics: Tactic[],
  allLanguages: Language[],
  existingStructures: ExistingStructure[],
  dbTemplateRegions?: DbTemplateRegion[]
): ConfigMap {
  const map: ConfigMap = new Map();

  // Prefer DB-backed template; fall back to in-code template.
  let regionNodes: { region: string; defaultLangIds: string[] }[];

  if (dbTemplateRegions && dbTemplateRegions.length > 0) {
    regionNodes = dbTemplateRegions.map((r) => ({
      region: r.region,
      defaultLangIds: r.defaultLangIds,
    }));
  } else {
    const template = getTemplate(campaignType);
    if (!template) return map;
    const langCodeToId = new Map(allLanguages.map((l) => [l.code, l.id]));
    regionNodes = template.regions.map((r) => ({
      region: r.region,
      defaultLangIds: r.defaultLanguageCodes
        .map((code) => langCodeToId.get(code))
        .filter((id): id is string => id !== undefined),
    }));
  }

  for (const regionNode of regionNodes) {
    for (const tactic of tactics) {
      const key = nodeKey(regionNode.region, tactic.id);

      const existing = existingStructures.find(
        (s) => s.region_name === regionNode.region && s.tactic_id === tactic.id
      );

      if (existing) {
        map.set(key, {
          langIds: new Set(existing.langIds),
          nameplateIds: new Set(existing.nameplateIds),
        });
      } else {
        map.set(key, {
          langIds: new Set(regionNode.defaultLangIds),
          nameplateIds: new Set(),
        });
      }
    }
  }
  return map;
}

// ─── DnD sub-components ───────────────────────────────────────────────────────

function DraggableChip({
  itemId,
  label,
  zone,
  selected,
}: {
  itemId: string;
  label: string;
  zone: string;
  selected: boolean;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${zone}::${itemId}`,
    data: { itemId, zone },
  });
  return (
    <span
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        "inline-flex items-center rounded px-3 py-1.5 text-xs font-bold cursor-grab active:cursor-grabbing touch-none select-none transition-opacity",
        isDragging && "opacity-30",
        selected
          ? "bg-foreground text-background"
          : "bg-muted text-muted-foreground"
      )}
    >
      {label}
    </span>
  );
}

function DropZone({
  id,
  title,
  count,
  children,
  emptyText,
}: {
  id: string;
  title: string;
  count: number;
  children: React.ReactNode;
  emptyText: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border p-4 min-h-[140px] transition-colors",
        isOver && "bg-muted/40 border-primary ring-1 ring-primary"
      )}
    >
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
          {title}
        </span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-bold text-muted-foreground">
          {count}
        </span>
      </div>
      {count === 0 ? (
        <p className="text-xs text-muted-foreground italic">{emptyText}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">{children}</div>
      )}
    </div>
  );
}

// ─── BuilderSidebar ───────────────────────────────────────────────────────────

function BuilderSidebar({
  campaignType,
  regions,
  tactics,
  configs,
  selectedRegion,
  selectedTacticId,
  onSelectRegion,
}: {
  campaignType: string;
  regions: RegionNode[];
  tactics: Tactic[];
  configs: ConfigMap;
  selectedRegion: string | null;
  selectedTacticId: string | null;
  onSelectRegion: (region: string) => void;
}) {
  const groups = useMemo(() => groupRegionsByParent(regions), [regions]);

  function isConfigured(region: string): boolean {
    return tactics.some((t) => {
      const cfg = configs.get(nodeKey(region, t.id));
      return cfg && cfg.nameplateIds.size > 0;
    });
  }

  return (
    <aside className="w-56 shrink-0 border-r border-border bg-card flex flex-col gap-0 overflow-y-auto">
      <div className="px-4 py-3 border-b border-border">
        <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          {campaignType}
        </span>
      </div>

      <div className="flex flex-col py-2">
        {groups.map(({ parent, children }) => (
          <div key={parent ?? "__root__"}>
            {parent && (
              <p className="px-4 py-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/60">
                {parent}
              </p>
            )}
            {children.map((r) => {
              const configured = isConfigured(r.region);
              const active = selectedRegion === r.region;
              return (
                <button
                  key={r.region}
                  onClick={() => onSelectRegion(r.region)}
                  className={cn(
                    "w-full flex items-center justify-between px-4 py-2 text-sm font-medium transition-colors text-left",
                    parent && "pl-7",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{r.region}</span>
                  {configured && (
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full shrink-0",
                        active ? "bg-primary-foreground" : "bg-foreground"
                      )}
                    />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </aside>
  );
}

// ─── LangPanel ────────────────────────────────────────────────────────────────

function LangPanel({
  allLanguages,
  selectedIds,
  onMove,
}: {
  allLanguages: Language[];
  selectedIds: Set<string>;
  onMove: (langId: string, to: "selected" | "available") => void;
}) {
  function handleDragEnd(event: DragEndEvent) {
    const { over, active } = event;
    if (!over) return;
    const { itemId, zone: fromZone } = active.data.current as {
      itemId: string;
      zone: string;
    };
    const targetZone = over.id as string;
    if (fromZone === targetZone) return;
    onMove(itemId, targetZone === "langSelected" ? "selected" : "available");
  }

  const available = allLanguages.filter((l) => !selectedIds.has(l.id));
  const selected = allLanguages.filter((l) => selectedIds.has(l.id));

  return (
    <DndContext id="lang-dnd" onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-2 gap-3">
        <DropZone
          id="langAvailable"
          title="Available Languages"
          count={available.length}
          emptyText="All languages selected"
        >
          {available.map((l) => (
            <DraggableChip
              key={l.id}
              itemId={l.id}
              label={l.code}
              zone="langAvailable"
              selected={false}
            />
          ))}
        </DropZone>
        <DropZone
          id="langSelected"
          title="Selected Languages"
          count={selected.length}
          emptyText="Drag languages here"
        >
          {selected.map((l) => (
            <DraggableChip
              key={l.id}
              itemId={l.id}
              label={l.code}
              zone="langSelected"
              selected={true}
            />
          ))}
        </DropZone>
      </div>
    </DndContext>
  );
}

// ─── NameplatePanel ───────────────────────────────────────────────────────────

function NameplatePanel({
  allNameplates,
  selectedIds,
  isSocial,
  onMove,
  onQuickCreate,
}: {
  allNameplates: Nameplate[];
  selectedIds: Set<string>;
  isSocial: boolean;
  onMove: (npId: string, to: "selected" | "available") => void;
  onQuickCreate: () => void;
}) {
  function handleDragEnd(event: DragEndEvent) {
    const { over, active } = event;
    if (!over) return;
    const { itemId, zone: fromZone } = active.data.current as {
      itemId: string;
      zone: string;
    };
    const targetZone = over.id as string;
    if (fromZone === targetZone) return;
    onMove(itemId, targetZone === "npSelected" ? "selected" : "available");
  }

  const available = allNameplates.filter((n) => {
    if (!n.active) return false;
    if (selectedIds.has(n.id)) return false;
    if (isSocial && n.audience) return true;
    if (isSocial) {
      const hasAudienceBracket = /\[.+\]/.test(n.name);
      return hasAudienceBracket;
    }
    return true;
  });

  const selected = allNameplates.filter((n) => selectedIds.has(n.id));

  function chipLabel(np: Nameplate): string {
    if (np.audience) return `${np.name} [${np.audience}]`;
    return np.name;
  }

  return (
    <DndContext id="np-dnd" onDragEnd={handleDragEnd}>
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <DropZone
            id="npAvailable"
            title="Available Nameplates"
            count={available.length}
            emptyText="No nameplates available"
          >
            {available.map((np) => (
              <DraggableChip
                key={np.id}
                itemId={np.id}
                label={chipLabel(np)}
                zone="npAvailable"
                selected={false}
              />
            ))}
          </DropZone>
          <DropZone
            id="npSelected"
            title="Selected Nameplates"
            count={selected.length}
            emptyText="Drag nameplates here"
          >
            {selected.map((np) => (
              <DraggableChip
                key={np.id}
                itemId={np.id}
                label={chipLabel(np)}
                zone="npSelected"
                selected={true}
              />
            ))}
          </DropZone>
        </div>
        <button
          type="button"
          onClick={onQuickCreate}
          className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
        >
          + New Nameplate
        </button>
      </div>
    </DndContext>
  );
}

// ─── QuickCreateNameplate ─────────────────────────────────────────────────────

function QuickCreateNameplate({
  onCreated,
  onClose,
}: {
  onCreated: (np: Nameplate) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState<string>("");
  const [audience, setAudience] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) return setError("Name is required.");

    setSaving(true);
    const supabase = createClient();
    const { data, error: insertError } = await supabase
      .from("nameplates")
      .insert({
        name: trimmedName,
        category: category || null,
        audience: audience || null,
      })
      .select()
      .single();

    setSaving(false);
    if (insertError) {
      setError(
        insertError.code === "23505"
          ? "A nameplate with this name already exists."
          : insertError.message
      );
      return;
    }
    onCreated(data as Nameplate);
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3 max-w-md">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-foreground">New Nameplate</h3>
        <button
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          ✕
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-muted-foreground">
            Name *
          </label>
          <Input
            autoFocus
            placeholder="RegularTires"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-8 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-muted-foreground">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm"
            >
              <option value="">— none —</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-muted-foreground">
              Audience
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="h-8 rounded-md border border-border bg-background px-2 text-sm"
            >
              <option value="">— none —</option>
              {AUDIENCES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>
        </div>

        {(name || category || audience) && (
          <p className="text-xs text-muted-foreground">
            Preview:{" "}
            <span className="font-bold text-foreground">
              {name || "…"}
              {audience ? ` [${audience}]` : ""}
            </span>
          </p>
        )}

        {error && <p className="text-xs text-destructive">{error}</p>}

        <div className="flex gap-2">
          <Button
            type="submit"
            size="sm"
            disabled={saving}
            className="bg-primary text-primary-foreground hover:bg-primary/90"
          >
            {saving ? "Saving…" : "Save"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

// ─── BuilderWorkspace ─────────────────────────────────────────────────────────

function BuilderWorkspace({
  campaignType,
  selectedRegion,
  regions,
  tactics,
  selectedTacticId,
  onSelectTactic,
  configs,
  allLanguages,
  allNameplates,
  onLangMove,
  onNameplateMove,
  onNameplateCreated,
}: {
  campaignType: string;
  selectedRegion: string | null;
  regions: RegionNode[];
  tactics: Tactic[];
  selectedTacticId: string | null;
  onSelectTactic: (tacticId: string) => void;
  configs: ConfigMap;
  allLanguages: Language[];
  allNameplates: Nameplate[];
  onLangMove: (langId: string, to: "selected" | "available") => void;
  onNameplateMove: (npId: string, to: "selected" | "available") => void;
  onNameplateCreated: (np: Nameplate) => void;
}) {
  const [showQuickCreate, setShowQuickCreate] = useState(false);

  const currentConfig = useMemo(() => {
    if (!selectedRegion || !selectedTacticId) return null;
    return configs.get(nodeKey(selectedRegion, selectedTacticId));
  }, [configs, selectedRegion, selectedTacticId]);

  const selectedTacticName = useMemo(
    () => tactics.find((t) => t.id === selectedTacticId)?.name ?? "",
    [tactics, selectedTacticId]
  );

  const isSocial = selectedTacticName === "Social";

  const template = getTemplate(campaignType);
  const templateTacticNames = new Set(template?.tacticNames ?? []);
  const orderedTactics = useMemo(() => {
    const order = template?.tacticNames ?? [];
    const indexed = new Map(order.map((n, i) => [n, i]));
    return [...tactics].sort(
      (a, b) =>
        (indexed.get(a.name) ?? 99) - (indexed.get(b.name) ?? 99)
    );
  }, [tactics, template]);

  if (!selectedRegion) {
    return (
      <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
        Select a region from the sidebar to begin configuring.
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto flex flex-col gap-6 p-6">
      {/* Breadcrumb */}
      {(() => {
        const parentLabel = regions.find((r) => r.region === selectedRegion)?.parent ?? null;
        return (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="font-semibold text-foreground">{campaignType}</span>
            {parentLabel && (
              <>
                <span>›</span>
                <span className="font-semibold text-foreground">{parentLabel}</span>
              </>
            )}
            <span>›</span>
            <span className="font-semibold text-foreground">{selectedRegion}</span>
            {selectedTacticId && (
              <>
                <span>›</span>
                <span className="font-semibold text-foreground">{selectedTacticName}</span>
              </>
            )}
          </div>
        );
      })()}

      {/* Tactic tabs */}
      {orderedTactics.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
          No tactics found. Add tactics to the database to enable configuration.
        </div>
      ) : null}
      <div className="flex flex-wrap gap-1.5">
        {orderedTactics.map((t) => {
          const cfg = configs.get(nodeKey(selectedRegion, t.id));
          const hasNps = (cfg?.nameplateIds.size ?? 0) > 0;
          const active = t.id === selectedTacticId;
          return (
            <button
              key={t.id}
              onClick={() => onSelectTactic(t.id)}
              className={cn(
                "flex items-center gap-1.5 rounded px-4 py-1.5 text-sm font-semibold transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {t.name}
              {hasNps && (
                <span
                  className={cn(
                    "h-1.5 w-1.5 rounded-full",
                    active ? "bg-primary-foreground" : "bg-foreground"
                  )}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Configuration panels */}
      {selectedTacticId && currentConfig ? (
        <div className="flex flex-col gap-6">
          {/* Languages */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Languages
            </h3>
            <LangPanel
              allLanguages={allLanguages}
              selectedIds={currentConfig.langIds}
              onMove={onLangMove}
            />
          </div>

          {/* Divider */}
          <div className="border-t border-border" />

          {/* Nameplates */}
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              Nameplates
            </h3>
            {showQuickCreate ? (
              <QuickCreateNameplate
                onCreated={(np) => {
                  onNameplateCreated(np);
                  setShowQuickCreate(false);
                }}
                onClose={() => setShowQuickCreate(false)}
              />
            ) : (
              <NameplatePanel
                allNameplates={allNameplates}
                selectedIds={currentConfig.nameplateIds}
                isSocial={isSocial}
                onMove={onNameplateMove}
                onQuickCreate={() => setShowQuickCreate(true)}
              />
            )}
          </div>

          {/* Per-node estimate */}
          <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground flex gap-6">
            <span>
              Languages:{" "}
              <strong className="text-foreground">
                {currentConfig.langIds.size}
              </strong>
            </span>
            <span>
              Nameplates:{" "}
              <strong className="text-foreground">
                {currentConfig.nameplateIds.size}
              </strong>
            </span>
            <span>
              Tracker items:{" "}
              <strong className="text-foreground">
                {currentConfig.langIds.size * currentConfig.nameplateIds.size}
              </strong>
            </span>
          </div>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Select a tactic above to configure languages and nameplates.
        </p>
      )}
    </div>
  );
}

// ─── PreviewBar ───────────────────────────────────────────────────────────────

function PreviewBar({
  campaignName,
  configs,
  allLanguages,
  tactics,
  isSocial,
  canGenerate,
  isGenerating,
  onGenerate,
  generateError,
}: {
  campaignName: string;
  configs: ConfigMap;
  allLanguages: Language[];
  tactics: Tactic[];
  isSocial: boolean;
  canGenerate: boolean;
  isGenerating: boolean;
  onGenerate: () => void;
  generateError: string | null;
}) {
  const stats = useMemo(() => {
    let structures = 0;
    let totalItems = 0;
    const allLangIds = new Set<string>();
    const allNpIds = new Set<string>();

    for (const [, cfg] of configs) {
      if (cfg.nameplateIds.size > 0) {
        structures++;
        totalItems += cfg.langIds.size * cfg.nameplateIds.size;
        for (const id of cfg.langIds) allLangIds.add(id);
        for (const id of cfg.nameplateIds) allNpIds.add(id);
      }
    }

    const socialTacticId = tactics.find((t) => t.name === "Social")?.id;
    const hasSocial = socialTacticId
      ? [...configs.entries()].some(
          ([key, cfg]) =>
            key.endsWith(`__${socialTacticId}`) && cfg.nameplateIds.size > 0
        )
      : false;

    return {
      structures,
      languages: allLangIds.size,
      nameplates: allNpIds.size,
      trackerItems: totalItems,
      hasSocial,
    };
  }, [configs, tactics]);

  return (
    <div className="shrink-0 border-t border-border bg-card px-6 py-4 flex items-center justify-between gap-6">
      {/* Live stats */}
      <div className="flex items-center gap-8 text-sm">
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Campaign
          </span>
          <span className="font-semibold text-foreground text-xs truncate max-w-[160px]">
            {campaignName}
          </span>
        </div>
        {(
          [
            ["Structures", stats.structures],
            ["Languages", stats.languages],
            ["Nameplates", stats.nameplates],
            ["Est. Items", stats.trackerItems],
          ] as [string, number][]
        ).map(([label, val]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              {label}
            </span>
            <span className="font-bold text-foreground tabular-nums">{val}</span>
          </div>
        ))}
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Social Workflow
          </span>
          <span
            className={cn(
              "text-xs font-semibold",
              stats.hasSocial ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {stats.hasSocial ? "Enabled" : "Disabled"}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col items-end gap-1">
        {generateError && (
          <p className="text-xs text-destructive">{generateError}</p>
        )}
        <Button
          onClick={onGenerate}
          disabled={!canGenerate || isGenerating || stats.structures === 0}
          className="bg-primary text-primary-foreground hover:bg-primary/90 font-bold"
        >
          {isGenerating ? "Generating…" : "Generate Campaign"}
        </Button>
        {stats.structures === 0 && (
          <p className="text-[10px] text-muted-foreground">
            Configure at least one tactic to generate.
          </p>
        )}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function StructureBuilderV2(props: Props) {
  const { campaign, tactics, allLanguages, allNameplates, userRole, existingStructures } = props;
  const router = useRouter();

  const template = getTemplate(campaign.campaign_type);
  const regions: RegionNode[] = props.dbTemplateRegions && props.dbTemplateRegions.length > 0
    ? props.dbTemplateRegions.map((r) => ({
        region: r.region,
        parent: r.parent,
        defaultLanguageCodes: [],
      }))
    : template?.regions ?? [];

  // ── State ──────────────────────────────────────────────────────────────────
  const [configs, setConfigs] = useState<ConfigMap>(() =>
    buildInitialConfigs(
      campaign.campaign_type,
      tactics,
      allLanguages,
      existingStructures,
      props.dbTemplateRegions
    )
  );

  const [selectedRegion, setSelectedRegion] = useState<string | null>(
    regions[0]?.region ?? null
  );

  const [selectedTacticId, setSelectedTacticId] = useState<string | null>(
    tactics[0]?.id ?? null
  );

  const [localNameplates, setLocalNameplates] =
    useState<Nameplate[]>(allNameplates);

  const [isDirty, setIsDirty] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [generateSuccess, setGenerateSuccess] = useState(false);

  const canGenerate =
    userRole === "admin" && campaign.status === "active" && !generateSuccess;

  // ── Handlers ───────────────────────────────────────────────────────────────

  function currentKey(): string | null {
    if (!selectedRegion || !selectedTacticId) return null;
    return nodeKey(selectedRegion, selectedTacticId);
  }

  function updateConfig(fn: (prev: NodeConfig) => NodeConfig) {
    const key = currentKey();
    if (!key) return;
    setConfigs((prev) => {
      const existing = prev.get(key) ?? {
        langIds: new Set<string>(),
        nameplateIds: new Set<string>(),
      };
      const next = new Map(prev);
      next.set(key, fn(existing));
      return next;
    });
    setIsDirty(true);
  }

  function handleLangMove(langId: string, to: "selected" | "available") {
    updateConfig((cfg) => {
      const newLangIds = new Set(cfg.langIds);
      if (to === "selected") newLangIds.add(langId);
      else newLangIds.delete(langId);
      return { ...cfg, langIds: newLangIds };
    });
  }

  function handleNameplateMove(npId: string, to: "selected" | "available") {
    updateConfig((cfg) => {
      const newNpIds = new Set(cfg.nameplateIds);
      if (to === "selected") newNpIds.add(npId);
      else newNpIds.delete(npId);
      return { ...cfg, nameplateIds: newNpIds };
    });
  }

  function handleNameplateCreated(np: Nameplate) {
    setLocalNameplates((prev) => [...prev, np]);
    handleNameplateMove(np.id, "selected");
  }

  function handleSelectRegion(region: string) {
    setSelectedRegion(region);
    // Auto-select first tactic so the workspace shows immediately on region click.
    if (!selectedTacticId && tactics.length > 0) {
      setSelectedTacticId(tactics[0].id);
    }
  }

  // ── Generate ───────────────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    setGenerateError(null);
    setIsGenerating(true);

    const supabase = createClient();

    try {
      for (const [key, cfg] of configs) {
        if (cfg.nameplateIds.size === 0) continue;

        const [region, tacticId] = key.split("__");

        // 1. Upsert structure
        const { data: structure, error: structErr } = await supabase
          .from("campaign_structures")
          .upsert(
            {
              campaign_id: campaign.id,
              tactic_id: tacticId,
              region_name: region,
            },
            { onConflict: "campaign_id,tactic_id,region_name", ignoreDuplicates: false }
          )
          .select()
          .single();

        if (structErr || !structure) {
          throw new Error(
            `Structure upsert failed (${region}/${tacticId}): ${structErr?.message}`
          );
        }

        const structureId: string = structure.id;

        // 2. Replace languages: delete old, insert new
        await supabase
          .from("campaign_structure_languages")
          .delete()
          .eq("campaign_structure_id", structureId);

        if (cfg.langIds.size > 0) {
          const { error: langErr } = await supabase
            .from("campaign_structure_languages")
            .insert(
              Array.from(cfg.langIds).map((lid) => ({
                campaign_structure_id: structureId,
                language_id: lid,
              }))
            );
          if (langErr)
            throw new Error(`Language insert failed: ${langErr.message}`);
        }

        // 3. Replace nameplates: delete old, insert new
        await supabase
          .from("campaign_structure_nameplates")
          .delete()
          .eq("campaign_structure_id", structureId);

        const { error: npErr } = await supabase
          .from("campaign_structure_nameplates")
          .insert(
            Array.from(cfg.nameplateIds).map((nid) => ({
              campaign_structure_id: structureId,
              nameplate_id: nid,
            }))
          );
        if (npErr)
          throw new Error(`Nameplate insert failed: ${npErr.message}`);

        // 4. Insert tracker items — upsert to avoid duplicates, preserve status
        const trackerRows = Array.from(cfg.nameplateIds).flatMap((npId) =>
          Array.from(cfg.langIds).map((langId) => ({
            campaign_structure_id: structureId,
            campaign_id: campaign.id,
            nameplate_id: npId,
            language_id: langId,
            status: "pending" as const,
          }))
        );

        if (trackerRows.length > 0) {
          const { error: trackerErr } = await supabase
            .from("campaign_tracker_items")
            .upsert(trackerRows, {
              onConflict: "campaign_id,nameplate_id,language_id",
              ignoreDuplicates: true,
            });
          if (trackerErr)
            throw new Error(
              `Tracker item insert failed: ${trackerErr.message}`
            );
        }
      }

      setGenerateSuccess(true);
      setIsDirty(false);
      router.push(`/campaigns/${campaign.id}`);
    } catch (err) {
      setGenerateError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsGenerating(false);
    }
  }, [campaign.id, configs, router]);

  // ── Computed for workspace ──────────────────────────────────────────────────
  const currentTacticName =
    tactics.find((t) => t.id === selectedTacticId)?.name ?? "";

  const hasRegions = regions.length > 0;

  if (!hasRegions) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-4 p-12">
        <p className="text-muted-foreground text-sm text-center max-w-sm">
          No template regions found for campaign type{" "}
          <strong>{campaign.campaign_type}</strong>.
        </p>
        <p className="text-xs text-muted-foreground text-center max-w-sm">
          Go to{" "}
          <strong>Campaign Types</strong> and configure the template for this
          type, then return here.
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/campaign-types")}
          >
            Manage Campaign Types
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              router.push(`/campaigns/${campaign.id}/structure`)
            }
          >
            Classic Builder
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Top header ──────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-border bg-card px-6 py-4 flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-3">
            <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">
              {campaign.campaign_type}
            </span>
            <h1 className="text-base font-bold text-foreground">
              {campaign.name}
            </h1>
            <span
              className={cn(
                "rounded px-2 py-0.5 text-[11px] font-semibold capitalize",
                campaign.status === "active"
                  ? "bg-muted text-foreground"
                  : "bg-muted text-muted-foreground"
              )}
            >
              {campaign.status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">Structure Builder V2</p>
        </div>
        {isDirty && (
          <span className="text-xs text-muted-foreground italic">
            Unsaved changes
          </span>
        )}
      </div>

      {/* ── Body: sidebar + workspace ────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">
        <BuilderSidebar
          campaignType={campaign.campaign_type}
          regions={regions}
          tactics={tactics}
          configs={configs}
          selectedRegion={selectedRegion}
          selectedTacticId={selectedTacticId}
          onSelectRegion={handleSelectRegion}
        />
        <BuilderWorkspace
          campaignType={campaign.campaign_type}
          selectedRegion={selectedRegion}
          regions={regions}
          tactics={tactics}
          selectedTacticId={selectedTacticId}
          onSelectTactic={setSelectedTacticId}
          configs={configs}
          allLanguages={allLanguages}
          allNameplates={localNameplates}
          onLangMove={handleLangMove}
          onNameplateMove={handleNameplateMove}
          onNameplateCreated={handleNameplateCreated}
        />
      </div>

      {/* ── Preview bar ──────────────────────────────────────────────────────── */}
      <PreviewBar
        campaignName={campaign.name}
        configs={configs}
        allLanguages={allLanguages}
        tactics={tactics}
        isSocial={currentTacticName === "Social"}
        canGenerate={canGenerate}
        isGenerating={isGenerating}
        onGenerate={handleGenerate}
        generateError={generateError}
      />
    </div>
  );
}
