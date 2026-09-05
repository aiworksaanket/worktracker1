"use client";

import { useState, useMemo, useCallback, useTransition, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useNavigateWithProgress } from "@/components/navigation-pending";
import {
  DndContext,
  type DragEndEvent,
  useDraggable,
  useDroppable,
} from "@dnd-kit/core";

import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { ApplyStructureDialog } from "@/components/apply-structure-dialog";
import { GroupMembershipChecklist } from "@/components/group-membership-checklist";
import { Button, filterButtonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  saveCampaignTypeTemplate,
  type TemplateRegionInput,
} from "@/app/(protected)/campaign-types/actions";
import { generateCampaignStructures, type GenerateNodeInput } from "@/app/(protected)/campaigns/actions";
import { BuilderFestiveAdsSection } from "@/components/builder-festive-ads-section";
import { orderTactics } from "@/lib/campaign-templates";
import type { CampaignReportingStreamConfig } from "@/lib/campaign-reporting-streams";
import { BuilderNameplatePicker } from "@/components/builder-nameplate-picker";
import { filterAvailableNameplates, mergeNameplate } from "@/lib/nameplates";
import {
  allowedNameplateIdsForType,
  type NameplateGroupView,
} from "@/lib/nameplate-groups";
import { regionHasLanguages } from "@/lib/tactic-languages";
import {
  DEFAULT_VARIANT,
  SOCIAL_TACTIC_NAME,
  variantsForTactic,
  variantKey,
  parseVariantKey,
} from "@/lib/variants";
import { Trash2, MoreVertical } from "lucide-react";
import type {
  CampaignStatus,
  CampaignType,
  CampaignTypeRegion,
  Language,
  Nameplate,
  Tactic,
} from "@/types/database";

// ─── Types ────────────────────────────────────────────────────────────────────

type LocalRegion = {
  dbId: string | null;
  region_name: string;
  parent_region_name: string | null;
  sort_order: number;
  /**
   * Key: variantKey(tacticId, variant) → selected language IDs.
   * Each tactic/variant maintains its own language list.
   */
  tacticLangIds: Map<string, Set<string>>;
  /**
   * Key: variantKey(tacticId, variant) → selected nameplate IDs.
   * Non-Social tactics have exactly one entry per tacticId keyed with "Regular".
   * Social tactic can have up to four entries (Regular/Animated/Video/Carousel).
   */
  tacticNameplateIds: Map<string, Set<string>>;
};

function buildGenerateNodes(regions: LocalRegion[]): GenerateNodeInput[] {
  const nodes: GenerateNodeInput[] = [];
  for (const region of regions) {
    for (const [key, npSet] of region.tacticNameplateIds) {
      if (npSet.size === 0) continue;
      const parsed = parseVariantKey(key);
      if (!parsed) continue;
      nodes.push({
        region: region.region_name,
        tacticId: parsed.tacticId,
        variant: parsed.variant,
        languageIds: Array.from(region.tacticLangIds.get(key) ?? []),
        nameplateIds: Array.from(npSet),
      });
    }
  }
  return nodes;
}

function buildTemplatePayloadFromRegions(
  regions: LocalRegion[],
): TemplateRegionInput[] {
  return regions.map((r) => {
    const tacticNameplates: {
      tacticId: string;
      variant: string;
      nameplateIds: string[];
    }[] = [];
    const tacticLanguages: {
      tacticId: string;
      variant: string;
      languageIds: string[];
    }[] = [];

    for (const [key, npIds] of r.tacticNameplateIds) {
      const parsed = parseVariantKey(key);
      if (!parsed) continue;
      tacticNameplates.push({
        tacticId: parsed.tacticId,
        variant: parsed.variant,
        nameplateIds: Array.from(npIds),
      });
    }

    for (const [key, langIds] of r.tacticLangIds) {
      const parsed = parseVariantKey(key);
      if (!parsed) continue;
      tacticLanguages.push({
        tacticId: parsed.tacticId,
        variant: parsed.variant,
        languageIds: Array.from(langIds),
      });
    }

    return {
      region_name: r.region_name,
      parent_region_name: r.parent_region_name,
      sort_order: r.sort_order,
      tacticLanguages,
      tacticNameplates,
    };
  });
}

/** When the builder is opened from the Campaign Workspace. */
export type CampaignContext = {
  id: string;
  name: string;
  campaign_type: string;
  status: CampaignStatus;
  /** Number of campaign_structures rows; 0 = not yet generated. */
  structureCount: number;
  festiveStream?: CampaignReportingStreamConfig;
};

type Props = {
  campaignType: CampaignType;
  initialRegions: (CampaignTypeRegion & {
    tacticLangIds: Record<string, string[]>;
    tacticNameplateIds: Record<string, string[]>;
  })[];
  allLanguages: Language[];
  allNameplates: Nameplate[];
  allTactics: Tactic[];
  userRole: "admin" | "team";
  /**
   * Groups to present in the Builder picker. Empty = no groups in the library
   * (legacy dual-list). When `restrictNameplatesToTypeGroups` is true these
   * are the type-linked groups only.
   */
  nameplateGroups?: NameplateGroupView[];
  /**
   * True when this campaign type has linked nameplate groups. Hides Unassigned
   * and limits new selections to those groups.
   */
  restrictNameplatesToTypeGroups?: boolean;
  /**
   * When provided, the builder is rendered in Campaign Workspace mode:
   * - Campaign header instead of Campaign Type header
   * - "Save Configuration" saves the Campaign Type template
   * - "Generate Campaign" / "Update Structure" builds or refreshes structures and tracker items
   */
  campaign?: CampaignContext;
};

// ─── Shared DnD primitives (same pattern throughout the app) ─────────────────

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

// ─── Region Sidebar ───────────────────────────────────────────────────────────

function BuilderSidebar({
  typeName,
  regions,
  selectedName,
  onSelect,
  isAdmin,
  onDelete,
  onApplyStructure,
}: {
  typeName: string;
  regions: LocalRegion[];
  selectedName: string | null;
  onSelect: (name: string) => void;
  isAdmin: boolean;
  onDelete: (regionName: string) => void;
  onApplyStructure: (regionName: string) => void;
}) {
  const [menuState, setMenuState] = useState<{
    regionName: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!menuState) return;
    function close() {
      setMenuState(null);
    }
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menuState]);
  const groups = useMemo(() => {
    const order: (string | null)[] = [];
    const map = new Map<string | null, LocalRegion[]>();
    for (const r of regions) {
      const key = r.parent_region_name;
      if (!map.has(key)) {
        order.push(key);
        map.set(key, []);
      }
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
              const hasLangs = regionHasLanguages(
                Object.fromEntries(
                  [...r.tacticLangIds.entries()].map(([k, v]) => [k, [...v]])
                )
              );
              return (
                <div
                  key={r.region_name}
                  className={cn(
                    "group relative flex items-center",
                    active && "bg-primary"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(r.region_name)}
                    className={cn(
                      "min-w-0 flex-1 flex items-center justify-between py-2 text-sm font-medium transition-colors text-left",
                      parent ? "pl-7 pr-1" : "px-4",
                      active
                        ? "text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <span className="truncate">{r.region_name}</span>
                    <span className="flex items-center gap-1 shrink-0 ml-1.5">
                      {r.dbId === null && (
                        <span
                          className={cn(
                            "text-[10px] italic",
                            active
                              ? "text-primary-foreground/70"
                              : "text-muted-foreground/60"
                          )}
                        >
                          new
                        </span>
                      )}
                      {hasLangs && r.dbId !== null && (
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full shrink-0",
                            active ? "bg-primary-foreground" : "bg-foreground"
                          )}
                        />
                      )}
                    </span>
                  </button>
                  {isAdmin && (
                    <div className="flex shrink-0 items-center gap-0.5 pr-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          setMenuState({
                            regionName: r.region_name,
                            x: Math.max(8, rect.right - 152),
                            y: rect.bottom + 4,
                          });
                        }}
                        className={cn(
                          "rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                          active
                            ? "text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                        aria-label={`Actions for ${r.region_name}`}
                        title="Apply structure"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(r.region_name)}
                        className={cn(
                          "rounded p-1 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100",
                          active
                            ? "text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10"
                            : "text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        )}
                        aria-label={`Delete ${r.region_name}`}
                        title={`Delete ${r.region_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {menuState &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            <button
              type="button"
              aria-label="Close menu"
              className="fixed inset-0 z-[60] cursor-default"
              onClick={() => setMenuState(null)}
            />
            <div
              className="fixed z-[70] w-[9.5rem] overflow-hidden rounded-md border border-border bg-popover py-1 shadow-lg"
              style={{ top: menuState.y, left: menuState.x }}
            >
              <button
                type="button"
                className="w-full px-3 py-1.5 text-left text-[11px] font-semibold leading-tight text-foreground hover:bg-muted"
                onClick={() => {
                  onApplyStructure(menuState.regionName);
                  setMenuState(null);
                }}
              >
                Apply structure…
              </button>
            </div>
          </>,
          document.body
        )}
    </aside>
  );
}

// ─── Quick Create Language ────────────────────────────────────────────────────

function QuickCreateLanguage({
  onCreated,
  onClose,
}: {
  onCreated: (lang: Language) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setIsCreating(true);
    setError(null);
    try {
      const { quickCreateLanguage } = await import(
        "@/app/(protected)/campaigns/actions"
      );
      const result = await quickCreateLanguage({ code: code.trim() });
      if (!result.ok) {
        setError(result.error ?? "Failed");
        return;
      }
      onCreated(result.language as Language);
    } catch {
      setError("Failed to create language.");
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2 rounded-lg border border-border p-3"
    >
      <p className="text-xs font-bold text-foreground">New Language</p>
      <div className="flex gap-2">
        <Input
          required
          autoFocus
          placeholder="EN-CA"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="h-7 flex-1 text-xs uppercase"
        />
        <Button type="submit" size="sm" disabled={isCreating}>
          {isCreating ? "…" : "Add"}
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
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </form>
  );
}

// ─── Language Panel ───────────────────────────────────────────────────────────

function LangPanel({
  allLanguages,
  selectedIds,
  onMove,
  onCreated,
  showCreate,
  onToggleCreate,
}: {
  allLanguages: Language[];
  selectedIds: Set<string>;
  onMove: (langId: string, to: "selected" | "available") => void;
  onCreated?: (lang: Language) => void;
  showCreate?: boolean;
  onToggleCreate?: () => void;
}) {
  function handleDragEnd(event: DragEndEvent) {
    const { over, active } = event;
    if (!over) return;
    const { itemId, zone } = active.data.current as {
      itemId: string;
      zone: string;
    };
    const target = over.id as string;
    if (zone === target) return;
    onMove(itemId, target === "langSelected" ? "selected" : "available");
  }

  const available = allLanguages.filter((l) => !selectedIds.has(l.id));
  const selected = allLanguages.filter((l) => selectedIds.has(l.id));

  return (
    <div className="flex flex-col gap-2">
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

      {/* Inline create */}
      {onCreated && onToggleCreate && (
        showCreate ? (
          <QuickCreateLanguage
            onCreated={(lang) => { onCreated(lang); onToggleCreate(); }}
            onClose={onToggleCreate}
          />
        ) : (
          <button
            type="button"
            onClick={onToggleCreate}
            className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
          >
            + New Language
          </button>
        )
      )}
    </div>
  );
}

// ─── Nameplate Panel ──────────────────────────────────────────────────────────

function NameplatePanel({
  allNameplates,
  selectedIds,
  onMove,
  onMoveMany,
  groups,
  restrictToTypeGroups,
}: {
  allNameplates: Nameplate[];
  selectedIds: Set<string>;
  onMove: (npId: string, to: "selected" | "available") => void;
  onMoveMany: (npIds: string[], to: "selected" | "available") => void;
  groups: NameplateGroupView[];
  restrictToTypeGroups: boolean;
}) {
  if (groups.length > 0) {
    return (
      <BuilderNameplatePicker
        allNameplates={allNameplates}
        selectedIds={selectedIds}
        groups={groups}
        showUnassigned={!restrictToTypeGroups}
        onMove={onMove}
        onMoveMany={onMoveMany}
      />
    );
  }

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

  function chipLabel(np: Nameplate): string {
    return np.audience ? `${np.name} [${np.audience}]` : np.name;
  }

  const available = filterAvailableNameplates(
    allNameplates,
    selectedIds,
    allowedNameplateIdsForType(groups)
  );

  const selected = allNameplates.filter((n) => selectedIds.has(n.id));

  return (
    <DndContext id="np-dnd" onDragEnd={handleDragEnd}>
      <p className="text-xs text-muted-foreground">
        No nameplate groups configured for this type — showing all nameplates.
      </p>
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
    </DndContext>
  );
}

// ─── Quick Create Nameplate ───────────────────────────────────────────────────

const AUDIENCES = [
  "FamilyBuilders",
  "AdventureSeekers",
  "UrbanDaytrippers",
  "AllOwners",
] as const;

function QuickCreateNameplate({
  onCreated,
  onClose,
  groups,
}: {
  onCreated: (np: Nameplate) => void;
  onClose: () => void;
  groups: NameplateGroupView[];
}) {
  const [name, setName] = useState("");
  const [audience, setAudience] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(
    () => new Set(groups.map((g) => g.id))
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) return setError("Name is required.");

    startTransition(async () => {
      const { quickCreateNameplate } = await import(
        "@/app/(protected)/campaigns/actions"
      );
      const result = await quickCreateNameplate({
        name: trimmedName,
        category: null,
        audience: audience || null,
        groupIds: Array.from(selectedGroupIds),
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      onCreated(result.nameplate);
    });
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
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-muted-foreground">
            Audience (optional, for Social segments)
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
        {groups.length > 0 ? (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-muted-foreground">
              Assign to Group
            </label>
            <GroupMembershipChecklist
              groups={groups}
              selectedIds={selectedGroupIds}
              disabled={isPending}
              onToggle={(id, checked) => {
                setSelectedGroupIds((prev) => {
                  const next = new Set(prev);
                  if (checked) next.add(id);
                  else next.delete(id);
                  return next;
                });
              }}
            />
          </div>
        ) : null}
        {(name || audience) && (
          <p className="text-xs text-muted-foreground">
            Preview:{" "}
            <span className="font-bold text-foreground">
              {name || "…"}
              {audience ? ` [${audience}]` : ""}
            </span>
            . Saved to the global library for all campaign types.
          </p>
        )}
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "Saving…" : "Save"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onClose}
            disabled={isPending}
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}

// ─── Add Region Form ──────────────────────────────────────────────────────────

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
    const resolvedParent =
      parent === "__custom__"
        ? customParent.trim().toUpperCase() || null
        : parent || null;
    onAdd(trimmedName, resolvedParent);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-border bg-card p-4 flex flex-col gap-3 max-w-sm"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold">Add Region</h3>
        <button
          type="button"
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          ✕
        </button>
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-muted-foreground">
          Region Name *
        </label>
        <Input
          autoFocus
          placeholder="NEWREGION"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 text-sm uppercase"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-muted-foreground">
          Parent Group (optional)
        </label>
        <select
          value={parent}
          onChange={(e) => setParent(e.target.value)}
          className="h-8 rounded-md border border-border bg-background px-2 text-sm"
        >
          <option value="">— none (top-level) —</option>
          {existingParents.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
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
        <Button type="submit" size="sm">
          Add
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
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function CampaignTypeBuilder({
  campaignType,
  initialRegions,
  allLanguages,
  allNameplates,
  allTactics,
  userRole,
  nameplateGroups = [],
  restrictNameplatesToTypeGroups = false,
  campaign,
}: Props) {
  const router = useRouter();
  const navigateWithProgress = useNavigateWithProgress();
  const isAdmin = userRole === "admin";
  const isCampaignMode = campaign !== undefined;
  const [builderSection, setBuilderSection] = useState<"regular" | "festive">(
    "regular"
  );
  const isFestiveSection = isCampaignMode && builderSection === "festive";

  const orderedTactics = useMemo(() => orderTactics(allTactics), [allTactics]);

  // ── Region state ───────────────────────────────────────────────────────────
  const [regions, setRegions] = useState<LocalRegion[]>(() =>
    initialRegions
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => ({
        dbId: r.id,
        region_name: r.region_name,
        parent_region_name: r.parent_region_name,
        sort_order: r.sort_order,
        tacticLangIds: new Map(
          Object.entries(r.tacticLangIds).map(([key, ids]) => [key, new Set(ids)])
        ),
        tacticNameplateIds: new Map(
          Object.entries(r.tacticNameplateIds).map(([tacticId, ids]) => [
            tacticId,
            new Set(ids),
          ])
        ),
      }))
  );

  const [localNameplates, setLocalNameplates] =
    useState<Nameplate[]>(allNameplates);

  useEffect(() => {
    setLocalNameplates(allNameplates);
  }, [allNameplates]);

  const [selectedRegionName, setSelectedRegionName] = useState<string | null>(
    initialRegions[0]?.region_name ?? null
  );
  const [selectedTacticId, setSelectedTacticId] = useState<string | null>(
    orderedTactics[0]?.id ?? null
  );
  const [selectedVariant, setSelectedVariant] = useState<string>(DEFAULT_VARIANT);

  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  // In campaign mode with no regions pre-configured, open the Add Region form automatically.
  const [showAddRegion, setShowAddRegion] = useState(
    () => isCampaignMode && initialRegions.length === 0 && userRole === "admin"
  );
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [showQuickCreateLang, setShowQuickCreateLang] = useState(false);
  const [regionToDelete, setRegionToDelete] = useState<string | null>(null);
  const [applyStructureSource, setApplyStructureSource] = useState<string | null>(
    null
  );

  const [localLanguages, setLocalLanguages] = useState<Language[]>(allLanguages);

  useEffect(() => {
    setLocalLanguages(allLanguages);
  }, [allLanguages]);

  // ── Generate (campaign mode only) ────────────────────────────────────────
  const [showGenerateDialog, setShowGenerateDialog] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);

  const selectedRegion =
    regions.find((r) => r.region_name === selectedRegionName) ?? null;

  const existingParents = useMemo(() => {
    const parents = new Set<string>();
    for (const r of regions) {
      if (r.parent_region_name) parents.add(r.parent_region_name);
    }
    return Array.from(parents);
  }, [regions]);

  const selectedTacticName =
    orderedTactics.find((t) => t.id === selectedTacticId)?.name ?? "";
  const isSocial = selectedTacticName === SOCIAL_TACTIC_NAME;

  // Variants available for the currently selected tactic.
  const currentTacticVariants = useMemo(
    () => variantsForTactic(selectedTacticName),
    [selectedTacticName]
  );

  // Current composite key for (selectedRegion, selectedTactic, selectedVariant)
  const currentCompositeKey = useMemo(
    () => (selectedTacticId ? variantKey(selectedTacticId, selectedVariant) : ""),
    [selectedTacticId, selectedVariant]
  );

  const currentLangIds: Set<string> = useMemo(() => {
    if (!selectedRegion || !currentCompositeKey) return new Set();
    return selectedRegion.tacticLangIds.get(currentCompositeKey) ?? new Set();
  }, [selectedRegion, currentCompositeKey]);

  // Current nameplate selection for the active (region, tactic, variant)
  const currentNpIds: Set<string> = useMemo(() => {
    if (!selectedRegion || !currentCompositeKey) return new Set();
    return selectedRegion.tacticNameplateIds.get(currentCompositeKey) ?? new Set();
  }, [selectedRegion, currentCompositeKey]);

  // Which tacticIds have at least one nameplate configured in ANY region+variant?
  const enabledTacticIds = useMemo(() => {
    const ids = new Set<string>();
    for (const region of regions) {
      for (const [key, npSet] of region.tacticNameplateIds) {
        if (npSet.size > 0) {
          const parsed = parseVariantKey(key);
          if (parsed) ids.add(parsed.tacticId);
        }
      }
    }
    return ids;
  }, [regions]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  function markDirty() {
    setIsDirty(true);
    setSaveSuccess(false);
  }

  function handleLangMove(langId: string, to: "selected" | "available") {
    if (!selectedRegionName || !currentCompositeKey) return;
    setRegions((prev) =>
      prev.map((r) => {
        if (r.region_name !== selectedRegionName) return r;
        const byKey = new Map(r.tacticLangIds);
        const cur = new Set(byKey.get(currentCompositeKey) ?? []);
        if (to === "selected") cur.add(langId);
        else cur.delete(langId);
        byKey.set(currentCompositeKey, cur);
        return { ...r, tacticLangIds: byKey };
      })
    );
    markDirty();
  }

  function handleNpMoveMany(
    npIds: string[],
    to: "selected" | "available"
  ) {
    if (!selectedRegionName || !currentCompositeKey || npIds.length === 0) {
      return;
    }
    setRegions((prev) =>
      prev.map((r) => {
        if (r.region_name !== selectedRegionName) return r;
        const byKey = new Map(r.tacticNameplateIds);
        const cur = new Set(byKey.get(currentCompositeKey) ?? []);
        for (const npId of npIds) {
          if (to === "selected") cur.add(npId);
          else cur.delete(npId);
        }
        byKey.set(currentCompositeKey, cur);
        return { ...r, tacticNameplateIds: byKey };
      })
    );
    markDirty();
  }

  function handleNpMove(npId: string, to: "selected" | "available") {
    handleNpMoveMany([npId], to);
  }

  function handleAddRegion(name: string, parent: string | null) {
    if (regions.some((r) => r.region_name === name)) return;
    const nextSort =
      regions.length > 0
        ? Math.max(...regions.map((r) => r.sort_order)) + 1
        : 1;
    setRegions((prev) => [
      ...prev,
      {
        dbId: null,
        region_name: name,
        parent_region_name: parent,
        sort_order: nextSort,
        tacticLangIds: new Map(),
        tacticNameplateIds: new Map(),
      },
    ]);
    setSelectedRegionName(name);
    setShowAddRegion(false);
    markDirty();
  }

  function handleRemoveRegion(regionName: string) {
    setRegionToDelete(regionName);
  }

  function confirmRemoveRegion() {
    if (!regionToDelete) return;
    setRegions((prev) => {
      const next = prev.filter(
        (r) =>
          r.region_name !== regionToDelete &&
          r.parent_region_name !== regionToDelete
      );
      if (selectedRegionName === regionToDelete) {
        setSelectedRegionName(next[0]?.region_name ?? null);
      } else if (
        prev.find((r) => r.region_name === selectedRegionName)?.parent_region_name ===
        regionToDelete
      ) {
        setSelectedRegionName(next[0]?.region_name ?? null);
      }
      return next;
    });
    setRegionToDelete(null);
    markDirty();
  }

  function handleApplyStructureComplete(nextRegions: LocalRegion[]) {
    setRegions(nextRegions);
    markDirty();
  }

  function handleNameplateCreated(np: Nameplate) {
    setLocalNameplates((prev) => mergeNameplate(prev, np));
    handleNpMove(np.id, "selected");
    setShowQuickCreate(false);
    router.refresh();
  }

  function handleLanguageCreated(lang: Language) {
    setLocalLanguages((prev) => [...prev, lang]);
    handleLangMove(lang.id, "selected");
    setShowQuickCreateLang(false);
  }

  // ── Summary metrics ────────────────────────────────────────────────────────

  const totalSubRegions = regions.filter((r) => r.parent_region_name !== null).length;
  const topLevelRegionCount = regions.filter((r) => r.parent_region_name === null).length;

  // Estimated tracker items = sum over all (region × tactic × variant) of (nameplates × languages)
  const { configuredTacticCount, estimatedTrackerItems } = useMemo(() => {
    // configuredTacticCount counts unique (region, tacticId) pairs that have nameplates.
    const tacticPairs = new Set<string>();
    let items = 0;
    for (const region of regions) {
      for (const [key, npSet] of region.tacticNameplateIds) {
        if (npSet.size > 0) {
          const parsed = parseVariantKey(key);
          if (parsed) tacticPairs.add(`${region.region_name}::${parsed.tacticId}`);
          const langCount = region.tacticLangIds.get(key)?.size ?? 0;
          items += npSet.size * langCount;
        }
      }
    }
    return { configuredTacticCount: tacticPairs.size, estimatedTrackerItems: items };
  }, [regions]);

  // ── Generate ───────────────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    if (!campaign) return;
    setGenerateError(null);
    setIsGenerating(true);

    try {
      const payload = buildTemplatePayloadFromRegions(regions);

      const saveResult = await saveCampaignTypeTemplate(
        campaignType.id,
        payload,
        campaign.id,
      );

      if (!saveResult.ok) {
        setGenerateError(saveResult.error);
        setShowGenerateDialog(false);
        return;
      }

      const result = await generateCampaignStructures(
        campaign.id,
        buildGenerateNodes(regions),
      );

      if (!result.ok) {
        setGenerateError(
          `Template saved, but Tracker sync failed: ${result.error}`,
        );
        setShowGenerateDialog(false);
        return;
      }

      setShowGenerateDialog(false);
      setIsDirty(false);
      setSaveSuccess(true);
      router.refresh();
      navigateWithProgress(`/campaigns/${campaign.id}`);
    } catch {
      setGenerateError("Generation failed. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  }, [campaign, campaignType.id, regions, router, navigateWithProgress]);

  // ── Save ───────────────────────────────────────────────────────────────────

  async function handleSave() {
    setSaveError(null);
    setIsSaving(true);

    const payload = buildTemplatePayloadFromRegions(regions);

    const result = await saveCampaignTypeTemplate(
      campaignType.id,
      payload,
      campaign?.id,
    );

    if (!result.ok) {
      setIsSaving(false);
      setSaveError(result.error);
      return;
    }

    if (campaign && (campaign.structureCount ?? 0) > 0) {
      const syncResult = await generateCampaignStructures(
        campaign.id,
        buildGenerateNodes(regions),
      );
      if (!syncResult.ok) {
        setIsSaving(false);
        setSaveError(
          `Template saved, but Tracker sync failed: ${syncResult.error}`,
        );
        return;
      }
    }

    setIsSaving(false);
    setIsDirty(false);
    setSaveSuccess(true);
    router.refresh();
  }

  // Campaign-mode status badge helpers
  const isGenerated = isCampaignMode && (campaign?.structureCount ?? 0) > 0;
  const statusLabel = !isCampaignMode
    ? null
    : campaign?.status === "archived"
    ? "Archived"
    : isGenerated
    ? "Generated"
    : "Draft";

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="shrink-0 border-b border-border bg-card px-6 py-4 flex items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5 min-w-0">
          {isCampaignMode ? (
            /* Campaign Workspace header */
            <>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base font-bold text-foreground truncate">
                  {campaign!.name}
                </h1>
                <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {campaign!.campaign_type}
                </span>
                {statusLabel && (
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
                      statusLabel === "Generated"
                        ? "bg-foreground/10 text-foreground"
                        : statusLabel === "Archived"
                        ? "border border-border text-muted-foreground"
                        : "border border-border text-muted-foreground"
                    )}
                  >
                    {statusLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                {isFestiveSection
                  ? "Configure Festive / Cultural Timeline reporting for this campaign."
                  : "Configure regions, nameplates and languages, then generate the campaign."}
              </p>
            </>
          ) : (
            /* Template-only header */
            <>
              <div className="flex items-center gap-3">
                <h1 className="text-base font-bold text-foreground">
                  {campaignType.name}
                </h1>
                <span className="text-xs text-muted-foreground">
                  Campaign Type Template
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Configure default nameplates and languages per region and tactic.
              </p>
            </>
          )}
        </div>

        {!isFestiveSection ? (
          <div className="flex items-center gap-3 shrink-0">
            {isDirty && (
              <span className="text-xs text-muted-foreground italic">
                Unsaved changes
              </span>
            )}
            {saveSuccess && !isDirty && (
              <span className="text-xs text-muted-foreground">✓ Saved</span>
            )}
            {isAdmin && (
              <Button
                variant="outline"
                onClick={handleSave}
                disabled={isSaving || !isDirty}
                size="sm"
              >
                {isSaving ? "Saving…" : isCampaignMode ? "Save Configuration" : "Save Template"}
              </Button>
            )}
            {isCampaignMode && isAdmin && (
              <Button
                onClick={() => setShowGenerateDialog(true)}
                disabled={regions.length === 0 || isGenerating}
                size="sm"
                className="font-bold"
              >
                {isGenerating
                  ? isGenerated
                    ? "Updating…"
                    : "Generating…"
                  : isGenerated
                    ? "Update Structure"
                    : "Generate Campaign"}
              </Button>
            )}
          </div>
        ) : null}
      </div>

      {isCampaignMode ? (
        <div className="shrink-0 border-b border-border bg-card px-6 py-2.5">
          <div
            className="flex flex-wrap gap-2"
            aria-label="Campaign Builder section"
          >
            <button
              type="button"
              aria-pressed={builderSection === "regular"}
              className={filterButtonVariants({
                active: builderSection === "regular",
              })}
              onClick={() => setBuilderSection("regular")}
            >
              Regular
            </button>
            <button
              type="button"
              aria-pressed={builderSection === "festive"}
              className={filterButtonVariants({
                active: builderSection === "festive",
              })}
              onClick={() => setBuilderSection("festive")}
            >
              Festive / Cultural
            </button>
          </div>
        </div>
      ) : null}

      {!isFestiveSection && saveError ? (
        <div className="shrink-0 bg-destructive/10 border-b border-destructive/20 px-6 py-2">
          <p className="text-xs text-destructive">{saveError}</p>
        </div>
      ) : null}
      {!isFestiveSection && generateError ? (
        <div className="shrink-0 bg-destructive/10 border-b border-destructive/20 px-6 py-2">
          <p className="text-xs text-destructive">{generateError}</p>
        </div>
      ) : null}

      {/* Regular body — stays mounted so unsaved structure edits survive section switches */}
      <div className="flex flex-1 overflow-hidden" hidden={isFestiveSection}>
        {/* Region Sidebar */}
        <BuilderSidebar
          typeName={campaignType.name}
          regions={regions}
          selectedName={selectedRegionName}
          onSelect={(name) => {
            setSelectedRegionName(name);
            setShowQuickCreate(false);
          }}
          isAdmin={isAdmin}
          onDelete={handleRemoveRegion}
          onApplyStructure={setApplyStructureSource}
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
                <span className="font-semibold text-foreground">
                  {campaignType.name}
                </span>
                {selectedRegion.parent_region_name && (
                  <>
                    <span>›</span>
                    <span className="font-semibold text-foreground">
                      {selectedRegion.parent_region_name}
                    </span>
                  </>
                )}
                <span>›</span>
                <span className="font-semibold text-foreground">
                  {selectedRegion.region_name}
                </span>
                {selectedTacticId && (
                  <>
                    <span>›</span>
                    <span className="font-semibold text-foreground">
                      {selectedTacticName}
                    </span>
                  </>
                )}
              </div>

              {/* Tactic tabs */}
              {orderedTactics.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {orderedTactics.map((t) => {
                    // A tactic is "has nameplates" when any variant has ≥1 NP in this region.
                    const hasNpsInRegion = Array.from(selectedRegion.tacticNameplateIds.entries()).some(
                      ([key, npSet]) => {
                        const parsed = parseVariantKey(key);
                        return parsed?.tacticId === t.id && npSet.size > 0;
                      }
                    );
                    // Globally enabled = at least one region has nameplates for this tactic.
                    const isEnabled = enabledTacticIds.has(t.id);
                    const active = t.id === selectedTacticId;
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          setSelectedTacticId(t.id);
                          setSelectedVariant(DEFAULT_VARIANT);
                          setShowQuickCreate(false);
                        }}
                        title={!isEnabled ? "No nameplates configured — excluded from generation" : undefined}
                        className={cn(
                          "flex items-center gap-1.5",
                          filterButtonVariants({ active }),
                          !active &&
                            !isEnabled &&
                            "border-dashed text-muted-foreground/50 hover:text-muted-foreground"
                        )}
                      >
                        {t.name}
                        {!isEnabled && (
                          <span className={cn(
                            "text-[9px] font-bold uppercase tracking-wide",
                            active ? "text-primary-foreground/60" : "text-muted-foreground/40"
                          )}>
                            off
                          </span>
                        )}
                        {hasNpsInRegion && isEnabled && (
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
              ) : (
                <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground">
                  No tactics found. Add tactics to the library first.
                </div>
              )}

              {/* Social variant sub-tabs — only shown when Social tactic is selected */}
              {selectedTacticId && isSocial && currentTacticVariants.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentTacticVariants.map((variant) => {
                    const key = variantKey(selectedTacticId, variant);
                    const hasNps = (selectedRegion.tacticNameplateIds.get(key)?.size ?? 0) > 0;
                    const active = variant === selectedVariant;
                    return (
                      <button
                        key={variant}
                        onClick={() => setSelectedVariant(variant)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                          active
                            ? "bg-foreground text-background"
                            : "border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        {variant}
                        {hasNps && (
                          <span
                            className={cn(
                              "h-1.5 w-1.5 rounded-full",
                              active ? "bg-background" : "bg-foreground"
                            )}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedTacticId && (
                <div className="flex flex-col gap-6">
                  {/* Info callout */}
                  {!isCampaignMode && (
                    <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
                      <strong className="text-foreground">Template Editor</strong>{" "}
                      — set the default nameplates and languages for{" "}
                      <strong className="text-foreground">
                        {selectedRegion.region_name}
                      </strong>{" "}
                      /{" "}
                      <strong className="text-foreground">
                        {selectedTacticName}{isSocial && selectedVariant !== DEFAULT_VARIANT ? ` – ${selectedVariant}` : ""}
                      </strong>
                      . These become the starting point every time a{" "}
                      <strong className="text-foreground">
                        {campaignType.name}
                      </strong>{" "}
                      campaign is built in the Structure Builder.
                    </div>
                  )}

                  {/* Nameplates */}
                  <div className="flex flex-col gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Default Nameplates
                    </h3>
                    {isAdmin ? (
                      <>
                        {showQuickCreate ? (
                          <QuickCreateNameplate
                            onCreated={handleNameplateCreated}
                            onClose={() => setShowQuickCreate(false)}
                            groups={nameplateGroups}
                          />
                        ) : (
                          <>
                            <NameplatePanel
                              allNameplates={localNameplates}
                              selectedIds={currentNpIds}
                              onMove={handleNpMove}
                              onMoveMany={handleNpMoveMany}
                              groups={nameplateGroups}
                              restrictToTypeGroups={restrictNameplatesToTypeGroups}
                            />
                            <button
                              type="button"
                              onClick={() => setShowQuickCreate(true)}
                              className="self-start text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors"
                            >
                              + New Nameplate
                            </button>
                          </>
                        )}
                      </>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {localNameplates
                          .filter((n) => currentNpIds.has(n.id))
                          .map((n) => (
                            <span
                              key={n.id}
                              className="inline-flex items-center rounded bg-foreground px-3 py-1.5 text-xs font-bold text-background"
                            >
                              {n.audience ? `${n.name} [${n.audience}]` : n.name}
                            </span>
                          ))}
                        {currentNpIds.size === 0 && (
                          <p className="text-xs text-muted-foreground italic">
                            No nameplates configured.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="border-t border-border" />

                  {/* Languages */}
                  <div className="flex flex-col gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                      Default Languages
                    </h3>
                    {isAdmin ? (
                      <LangPanel
                        allLanguages={localLanguages}
                        selectedIds={currentLangIds}
                        onMove={handleLangMove}
                        onCreated={handleLanguageCreated}
                        showCreate={showQuickCreateLang}
                        onToggleCreate={() => setShowQuickCreateLang((v) => !v)}
                      />
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {localLanguages
                          .filter((l) =>
                            currentLangIds.has(l.id)
                          )
                          .map((l) => (
                            <span
                              key={l.id}
                              className="inline-flex items-center rounded bg-foreground px-3 py-1.5 text-xs font-bold text-background"
                            >
                              {l.code}
                            </span>
                          ))}
                        {currentLangIds.size === 0 && (
                          <p className="text-xs text-muted-foreground italic">
                            No languages configured.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Per-node summary */}
                  <div className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-xs text-muted-foreground flex gap-6">
                    <span>
                      Default nameplates:{" "}
                      <strong className="text-foreground">
                        {currentNpIds.size}
                      </strong>
                    </span>
                    <span>
                      Default languages:{" "}
                      <strong className="text-foreground">
                        {currentLangIds.size}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 gap-5 p-12 text-center">
              {regions.length === 0 ? (
                isCampaignMode ? (
                  /* Campaign mode: rich onboarding */
                  <>
                    <div className="flex flex-col gap-2">
                      <p className="text-sm font-semibold text-foreground">
                        No campaign structure configured yet.
                      </p>
                      <p className="text-xs text-muted-foreground max-w-xs">
                        Start by adding your first Region. You can configure Sub
                        Regions, Tactics, Nameplates, and Languages for each one.
                      </p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowAddRegion(true)}
                        className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition-colors"
                      >
                        + Add Region
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Add regions to begin configuring this template.
                  </p>
                )
              ) : (
                <p className="text-sm text-muted-foreground">
                  Select a region from the sidebar to configure it.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {isCampaignMode && campaign ? (
        <div
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
          hidden={builderSection !== "festive"}
        >
          <BuilderFestiveAdsSection
            campaignId={campaign.id}
            isAdmin={isAdmin}
            initial={
              campaign.festiveStream ?? {
                id: null,
                campaignId: campaign.id,
                name: "",
                enabled: false,
                sortOrder: 0,
                languageIds: [],
                regionNames: [],
                tacticIds: [],
                nameplateIds: [],
              }
            }
            languages={localLanguages}
            regions={regions.map((r) => ({
              name: r.region_name,
              parent: r.parent_region_name,
            }))}
            tactics={orderedTactics}
            nameplates={localNameplates}
          />
        </div>
      ) : null}

      {/* Bottom summary bar */}
      <div
        className="shrink-0 border-t border-border bg-card px-6 py-3 flex flex-wrap items-center gap-x-8 gap-y-1"
        hidden={isFestiveSection}
      >
        {(isCampaignMode
          ? [
              ["Regions", topLevelRegionCount],
              ["Sub Regions", totalSubRegions],
              ["Configured Tactics", configuredTacticCount],
              ["Est. Tracker Items", estimatedTrackerItems],
            ]
          : [
              ["Regions", regions.length],
              [
                "Default Languages",
                regions.reduce((s, r) => {
                  for (const ids of r.tacticLangIds.values()) s += ids.size;
                  return s;
                }, 0),
              ],
              [
                "Default Nameplates",
                regions.reduce((s, r) => {
                  let total = 0;
                  for (const npSet of r.tacticNameplateIds.values()) total += npSet.size;
                  return s + total;
                }, 0),
              ],
            ]
        ).map(([label, val]) => (
          <div key={label as string} className="flex flex-col gap-0.5">
            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              {label}
            </span>
            <span className="font-bold text-foreground tabular-nums">{val}</span>
          </div>
        ))}
      </div>

      {/* ── Generate / update structure confirmation dialog ──────────────── */}
      {isCampaignMode && (
        <Dialog open={showGenerateDialog} onOpenChange={setShowGenerateDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {isGenerated ? "Update Structure" : "Generate Campaign"}
              </DialogTitle>
              <DialogDescription>
                {isGenerated
                  ? "This will reconcile tracker items with the current configuration. Tracker items and timeline history for any removed regions, nameplates, or languages will be permanently deleted and cannot be recovered."
                  : "This will create all campaign structures and tracker items based on the current configuration. You can update the structure at any time to add new items."}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-4 text-sm">
              {[
                ["Campaign", campaign!.name],
                ["Type", campaign!.campaign_type],
                ["Regions", String(topLevelRegionCount)],
                ["Sub Regions", String(totalSubRegions)],
                ["Configured Tactics", String(configuredTacticCount)],
                ["Estimated Tracker Items", String(estimatedTrackerItems)],
              ].map(([label, val]) => (
                <div key={label} className="flex flex-col gap-0.5">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                    {label}
                  </span>
                  <span className="font-semibold text-foreground">{val}</span>
                </div>
              ))}
            </div>

            {generateError && (
              <p className="text-xs text-destructive">{generateError}</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => setShowGenerateDialog(false)}
                disabled={isGenerating}
              >
                Cancel
              </Button>
              <Button
                onClick={handleGenerate}
                disabled={isGenerating || configuredTacticCount === 0}
                variant={isGenerated ? "destructive" : undefined}
                className="font-bold"
              >
                {isGenerating
                  ? isGenerated
                    ? "Updating…"
                    : "Generating…"
                  : isGenerated
                    ? "Update"
                    : "Generate"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      <ApplyStructureDialog
        open={applyStructureSource !== null}
        onOpenChange={(open) => {
          if (!open) setApplyStructureSource(null);
        }}
        typeName={campaignType.name}
        sourceRegionName={applyStructureSource}
        regions={regions}
        allTactics={allTactics}
        onApply={(next) =>
          handleApplyStructureComplete(next as LocalRegion[])
        }
      />

      <ConfirmDialog
        open={regionToDelete !== null}
        title="Delete region"
        message={
          regionToDelete
            ? `Remove "${regionToDelete}" from this template? Its generated tracker data will be removed when you save, and it will disappear from the dashboard and pending sections.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={confirmRemoveRegion}
        onCancel={() => setRegionToDelete(null)}
      />
    </div>
  );
}
