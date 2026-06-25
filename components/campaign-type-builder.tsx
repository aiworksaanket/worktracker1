"use client";

import { useState, useMemo } from "react";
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
import type {
  CampaignType,
  CampaignTypeRegion,
  Language,
} from "@/types/database";

// ─── Types ────────────────────────────────────────────────────────────────────

type LocalRegion = {
  dbId: string | null; // null = new, not yet persisted
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  selectedLangIds: Set<string>;
};

type Props = {
  campaignType: CampaignType;
  initialRegions: (CampaignTypeRegion & { defaultLangIds: string[] })[];
  allLanguages: Language[];
  userRole: "admin" | "team";
};

// ─── DnD sub-components (same pattern as structure-builder-v2) ────────────────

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

// ─── Sidebar ──────────────────────────────────────────────────────────────────

function BuilderSidebar({
  typeName,
  regions,
  selectedName,
  onSelect,
}: {
  typeName: string;
  regions: LocalRegion[];
  selectedName: string | null;
  onSelect: (name: string) => void;
}) {
  const groups = useMemo(() => {
    const order: (string | null)[] = [];
    const map = new Map<string | null, LocalRegion[]>();
    for (const r of regions) {
      const key = r.parent_region_name;
      if (!map.has(key)) { order.push(key); map.set(key, []); }
      map.get(key)!.push(r);
    }
    return order.map((p) => ({ parent: p, children: map.get(p)! }));
  }, [regions]);

  return (
    <aside className="w-56 shrink-0 border-r border-border bg-card flex flex-col overflow-y-auto">
      <div className="px-4 py-3 border-b border-border">
        <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
          {typeName}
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
              const active = r.region_name === selectedName;
              const hasLangs = r.selectedLangIds.size > 0;
              return (
                <button
                  key={r.region_name}
                  onClick={() => onSelect(r.region_name)}
                  className={cn(
                    "w-full flex items-center justify-between px-4 py-2 text-sm font-medium transition-colors text-left",
                    parent && "pl-7",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <span>{r.region_name}</span>
                  {r.dbId === null && (
                    <span className={cn("text-[10px] italic", active ? "text-primary-foreground/70" : "text-muted-foreground/60")}>
                      new
                    </span>
                  )}
                  {hasLangs && r.dbId !== null && (
                    <span className={cn("h-1.5 w-1.5 rounded-full shrink-0", active ? "bg-primary-foreground" : "bg-foreground")} />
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

// ─── Language DnD panel ───────────────────────────────────────────────────────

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
    const { itemId, zone } = active.data.current as { itemId: string; zone: string };
    const target = over.id as string;
    if (zone === target) return;
    onMove(itemId, target === "langSelected" ? "selected" : "available");
  }

  const available = allLanguages.filter((l) => !selectedIds.has(l.id));
  const selected = allLanguages.filter((l) => selectedIds.has(l.id));

  return (
    <DndContext id="lang-dnd" onDragEnd={handleDragEnd}>
      <div className="grid grid-cols-2 gap-3">
        <DropZone id="langAvailable" title="Available Languages" count={available.length} emptyText="All languages selected">
          {available.map((l) => (
            <DraggableChip key={l.id} itemId={l.id} label={l.code} zone="langAvailable" selected={false} />
          ))}
        </DropZone>
        <DropZone id="langSelected" title="Selected Languages" count={selected.length} emptyText="Drag languages here">
          {selected.map((l) => (
            <DraggableChip key={l.id} itemId={l.id} label={l.code} zone="langSelected" selected={true} />
          ))}
        </DropZone>
      </div>
    </DndContext>
  );
}

// ─── Add Region form ──────────────────────────────────────────────────────────

function AddRegionForm({
  existingParents,
  onAdd,
  onClose,
}: {
  existingParents: string[];
  onAdd: (name: string, parent: string | null) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [customParent, setCustomParent] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = name.trim().toUpperCase();
    if (!trimmedName) return;
    const resolvedParent = parent === "__custom__"
      ? (customParent.trim().toUpperCase() || null)
      : (parent || null);
    onAdd(trimmedName, resolvedParent);
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3 max-w-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Add Region</h3>
        <button type="button" onClick={onClose} className="text-xs text-muted-foreground hover:text-foreground">✕</button>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-muted-foreground">Region Name *</label>
        <Input
          autoFocus
          placeholder="NEWREGION"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 text-sm uppercase"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-muted-foreground">Parent Group (optional)</label>
        <select
          value={parent}
          onChange={(e) => setParent(e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-sm"
        >
          <option value="">— none (top-level) —</option>
          {existingParents.map((p) => (
            <option key={p} value={p}>{p}</option>
          ))}
          <option value="__custom__">Custom…</option>
        </select>
      </div>
      {parent === "__custom__" && (
        <Input
          placeholder="PARENTNAME"
          value={customParent}
          onChange={(e) => setCustomParent(e.target.value)}
          className="h-8 text-sm uppercase"
        />
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm">Add</Button>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
      </div>
    </form>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CampaignTypeBuilder({
  campaignType,
  initialRegions,
  allLanguages,
  userRole,
}: Props) {
  const router = useRouter();
  const isAdmin = userRole === "admin";

  // ── State ──────────────────────────────────────────────────────────────────
  const [regions, setRegions] = useState<LocalRegion[]>(() =>
    initialRegions
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({
        dbId: r.id,
        region_name: r.region_name,
        parent_region_name: r.parent_region_name,
        sort_order: r.sort_order,
        selectedLangIds: new Set(r.defaultLangIds),
      }))
  );

  const [selectedRegionName, setSelectedRegionName] = useState<string | null>(
    initialRegions[0]?.region_name ?? null
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showAddRegion, setShowAddRegion] = useState(false);

  const selectedRegion = regions.find((r) => r.region_name === selectedRegionName) ?? null;

  const existingParents = useMemo(() => {
    const parents = new Set<string>();
    for (const r of regions) {
      if (r.parent_region_name) parents.add(r.parent_region_name);
    }
    return Array.from(parents);
  }, [regions]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  function handleLangMove(langId: string, to: "selected" | "available") {
    if (!selectedRegionName) return;
    setRegions((prev) =>
      prev.map((r) => {
        if (r.region_name !== selectedRegionName) return r;
        const newIds = new Set(r.selectedLangIds);
        if (to === "selected") newIds.add(langId);
        else newIds.delete(langId);
        return { ...r, selectedLangIds: newIds };
      })
    );
    setIsDirty(true);
    setSaveSuccess(false);
  }

  function handleAddRegion(name: string, parent: string | null) {
    if (regions.some((r) => r.region_name === name)) return;
    const nextSort = regions.length > 0 ? Math.max(...regions.map((r) => r.sort_order)) + 1 : 1;
    setRegions((prev) => [
      ...prev,
      {
        dbId: null,
        region_name: name,
        parent_region_name: parent,
        sort_order: nextSort,
        selectedLangIds: new Set(),
      },
    ]);
    setSelectedRegionName(name);
    setShowAddRegion(false);
    setIsDirty(true);
    setSaveSuccess(false);
  }

  // ── Save ───────────────────────────────────────────────────────────────────

  async function handleSave() {
    setSaveError(null);
    setIsSaving(true);

    const supabase = createClient();

    try {
      for (const region of regions) {
        let regionId = region.dbId;

        // Insert new region if needed
        if (!regionId) {
          const { data: newRegion, error: regionErr } = await supabase
            .from("campaign_type_regions")
            .insert({
              campaign_type_id: campaignType.id,
              region_name: region.region_name,
              parent_region_name: region.parent_region_name,
              sort_order: region.sort_order,
            })
            .select()
            .single();

          if (regionErr || !newRegion) {
            throw new Error(`Region insert failed (${region.region_name}): ${regionErr?.message}`);
          }
          regionId = newRegion.id;

          // Update local state with dbId
          setRegions((prev) =>
            prev.map((r) =>
              r.region_name === region.region_name ? { ...r, dbId: regionId } : r
            )
          );
        }

        // Replace language selections: delete then insert
        await supabase
          .from("campaign_type_region_languages")
          .delete()
          .eq("campaign_type_region_id", regionId);

        if (region.selectedLangIds.size > 0) {
          const { error: langErr } = await supabase
            .from("campaign_type_region_languages")
            .insert(
              Array.from(region.selectedLangIds).map((langId) => ({
                campaign_type_region_id: regionId,
                language_id: langId,
              }))
            );
          if (langErr) throw new Error(`Language save failed (${region.region_name}): ${langErr.message}`);
        }
      }

      setIsDirty(false);
      setSaveSuccess(true);
      router.refresh();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setIsSaving(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="shrink-0 border-b border-border bg-card px-6 py-4 flex items-center justify-between">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold text-foreground">{campaignType.name}</h1>
            <span className="text-xs text-muted-foreground">Campaign Type Template</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Configure default language selections for each region.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isDirty && <span className="text-xs text-muted-foreground italic">Unsaved changes</span>}
          {saveSuccess && !isDirty && <span className="text-xs text-muted-foreground">✓ Saved</span>}
          {isAdmin && (
            <Button
              onClick={handleSave}
              disabled={isSaving || !isDirty}
              size="sm"
            >
              {isSaving ? "Saving…" : "Save Template"}
            </Button>
          )}
        </div>
      </div>

      {saveError && (
        <div className="shrink-0 bg-destructive/10 border-b border-destructive/20 px-6 py-2">
          <p className="text-xs text-destructive">{saveError}</p>
        </div>
      )}

      {/* Body */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <BuilderSidebar
          typeName={campaignType.name}
          regions={regions}
          selectedName={selectedRegionName}
          onSelect={setSelectedRegionName}
        />

        {/* Workspace */}
        <div className="flex-1 overflow-y-auto flex flex-col gap-6 p-6">
          {/* Add region */}
          {isAdmin && (
            <div>
              {showAddRegion ? (
                <AddRegionForm
                  existingParents={existingParents}
                  onAdd={handleAddRegion}
                  onClose={() => setShowAddRegion(false)}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddRegion(true)}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                >
                  + Add Region
                </button>
              )}
            </div>
          )}

          {selectedRegion ? (
            <>
              {/* Breadcrumb */}
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <span className="font-semibold text-foreground">{campaignType.name}</span>
                {selectedRegion.parent_region_name && (
                  <>
                    <span>›</span>
                    <span className="font-semibold text-foreground">{selectedRegion.parent_region_name}</span>
                  </>
                )}
                <span>›</span>
                <span className="font-semibold text-foreground">{selectedRegion.region_name}</span>
              </div>

              {/* Info callout */}
              <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                <strong className="text-foreground">Template Editor</strong> — set the default languages for this region.
                {" "}These become the starting point when a campaign of type{" "}
                <strong className="text-foreground">{campaignType.name}</strong> is created.
                {" "}To configure tactics and nameplates for a specific campaign, open that campaign and click{" "}
                <strong className="text-foreground">Builder V2</strong>.
              </div>

              {/* Language DnD */}
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Default Languages
                </h3>
                {isAdmin ? (
                  <LangPanel
                    allLanguages={allLanguages}
                    selectedIds={selectedRegion.selectedLangIds}
                    onMove={handleLangMove}
                  />
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {allLanguages
                      .filter((l) => selectedRegion.selectedLangIds.has(l.id))
                      .map((l) => (
                        <span
                          key={l.id}
                          className="inline-flex items-center rounded bg-foreground px-3 py-1.5 text-xs font-bold text-background"
                        >
                          {l.code}
                        </span>
                      ))}
                    {selectedRegion.selectedLangIds.size === 0 && (
                      <p className="text-xs text-muted-foreground italic">No languages configured.</p>
                    )}
                  </div>
                )}
              </div>

              {/* Per-region count */}
              <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
                Default languages:{" "}
                <strong className="text-foreground">{selectedRegion.selectedLangIds.size}</strong>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center flex-1 text-sm text-muted-foreground">
              {regions.length === 0
                ? "Add regions to begin configuring this template."
                : "Select a region from the sidebar."}
            </div>
          )}
        </div>
      </div>

      {/* Bottom summary bar */}
      <div className="shrink-0 border-t border-border bg-card px-6 py-3 flex items-center gap-8 text-sm">
        {(
          [
            ["Regions", regions.length],
            ["Total Default Languages", regions.reduce((s, r) => s + r.selectedLangIds.size, 0)],
          ] as [string, number][]
        ).map(([label, val]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{label}</span>
            <span className="font-bold text-foreground tabular-nums">{val}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
