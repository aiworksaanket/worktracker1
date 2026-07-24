"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import type { PostgrestError } from "@supabase/supabase-js";

import { toast } from "sonner";

import { createClient } from "@/lib/supabase/client";
import { campaignTodayKey, formatGoLiveDateChip } from "@/lib/go-live-date";
import { setNavigationGuard } from "@/lib/navigation-guard";
import { useNavigateWithProgress } from "@/components/navigation-pending";
import { cn } from "@/lib/utils";
import {
  GoLiveDateChangeButton,
  GoLiveDateEditorPanel,
} from "@/components/go-live-date-editor-bar";
import { EmptyState } from "@/components/empty-state";
import { InlineAlert } from "@/components/inline-alert";
import { PageHeader } from "@/components/page-header";
import { Button, filterButtonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HistoryModal } from "@/components/history-modal";
import type { CampaignStatus, Role, TrackerItem } from "@/types/database";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import { CampaignStatusSelector } from "@/components/campaign-status-selector";

// ---------------------------------------------------------------------------
// Shared types (exported for the server page)
// ---------------------------------------------------------------------------

/** Pending region-or-tactic switch while dirty state exists. */
type PendingSwitch =
  | { type: "region"; value: string }
  | { type: "tactic"; value: string };

/** All data needed to represent one structure's tracker scope. */
export type StructureData = {
  id: string;
  region: string;
  tacticId: string;
  tacticName: string;
  /** Creative variant (e.g. "Regular", "Animated"). "Regular" for all non-Social structures. */
  variant: string;
  nameplateIds: string[];
  languageIds: string[];
};

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

type ItemStatus = "pending" | "approval_pending" | "live";

type TrackerGroupLanguage = {
  code: string;
  itemId: string;
  currentStatus: ItemStatus;
  goLiveDate: string | null;
};

type TrackerGroup = {
  nameplate_id: string;
  nameplate_name: string;
  languages: TrackerGroupLanguage[];
};

type FlatItem = TrackerGroupLanguage & {
  nameplate_id: string;
  nameplate_name: string;
  status: ItemStatus;
};

type ActiveDrag =
  | { type: "chip"; code: string }
  | { type: "card"; name: string; count: number };

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract the audience segment from "Name [Audience]" → "Audience". */
function extractAudience(name: string): string | null {
  const m = name.match(/\[(.+)\]$/);
  return m ? m[1] : null;
}

/** Strip the "[Audience]" suffix for display inside a card. */
function stripAudience(name: string): string {
  return name.replace(/\s*\[.+\]$/, "").trim();
}

/**
 * Group TrackerGroup[] by their audience segment.
 * Returns entries sorted: no-audience first, then alphabetical by audience.
 */
function groupByAudience(
  groups: TrackerGroup[]
): Array<{ audience: string | null; items: TrackerGroup[] }> {
  const map = new Map<string, TrackerGroup[]>();
  const NULL_KEY = "__none__";
  for (const g of groups) {
    const key = extractAudience(g.nameplate_name) ?? NULL_KEY;
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(g);
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => {
      if (a === NULL_KEY) return -1;
      if (b === NULL_KEY) return 1;
      return a.localeCompare(b);
    })
    .map(([key, grps]) => ({
      audience: key === NULL_KEY ? null : key,
      items: grps.sort((a, b) =>
        stripAudience(a.nameplate_name).localeCompare(
          stripAudience(b.nameplate_name)
        )
      ),
    }));
}

function groupByNameplate(items: FlatItem[]): TrackerGroup[] {
  const map = new Map<string, { name: string; langs: TrackerGroupLanguage[] }>();
  for (const item of items) {
    if (!map.has(item.nameplate_id)) {
      map.set(item.nameplate_id, { name: item.nameplate_name, langs: [] });
    }
    map.get(item.nameplate_id)!.langs.push({
      itemId: item.itemId,
      code: item.code,
      currentStatus: item.status,
      goLiveDate: item.goLiveDate,
    });
  }
  return Array.from(map.entries()).map(([nameplate_id, { name, langs }]) => ({
    nameplate_id,
    nameplate_name: name,
    languages: langs.sort((a, b) => a.code.localeCompare(b.code)),
  }));
}

/** Keep the current tactic when switching region if it exists in the new scope. */
function resolveTacticForRegion(
  structures: StructureData[],
  region: string,
  preferredTacticId: string
): string {
  const seen = new Set<string>();
  const tactics: StructureData[] = [];
  for (const s of structures) {
    if (s.region !== region) continue;
    if (!seen.has(s.tacticId)) {
      seen.add(s.tacticId);
      tactics.push(s);
    }
  }
  tactics.sort((a, b) => a.tacticName.localeCompare(b.tacticName));
  if (
    preferredTacticId &&
    tactics.some((t) => t.tacticId === preferredTacticId)
  ) {
    return preferredTacticId;
  }
  return tactics[0]?.tacticId ?? "";
}

function formatPostgrestError(error: PostgrestError): string {
  return [
    error.message,
    error.code ? `code: ${error.code}` : null,
    error.details ? `details: ${error.details}` : null,
    error.hint ? `hint: ${error.hint}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** User-facing save error — keep Postgrest detail in the console only. */
function humanizeSaveError(error: PostgrestError): string {
  const msg = error.message?.toLowerCase() ?? "";
  if (msg.includes("network") || msg.includes("fetch")) {
    return "Network error — check your connection and try again.";
  }
  if (msg.includes("permission") || msg.includes("policy") || error.code === "42501") {
    return "You don’t have permission to update these items.";
  }
  return "Couldn’t save some changes. Please try again.";
}

// ---------------------------------------------------------------------------
// Sub-components (DnD)
// ---------------------------------------------------------------------------

function ChipLabel({
  code,
  goLiveDate,
  dateEditMode,
}: {
  code: string;
  goLiveDate: string | null;
  dateEditMode?: boolean;
}) {
  const dateLabel =
    dateEditMode && goLiveDate ? formatGoLiveDateChip(goLiveDate) : null;
  if (!dateLabel) return <>{code}</>;
  return (
    <>
      {code}{" "}
      <span className="font-bold text-primary">{dateLabel}</span>
    </>
  );
}

function DraggableChip({
  itemId,
  code,
  currentStatus,
  goLiveDate,
  compact,
  dateEditMode,
  isSelected,
  canSelect,
  onToggleSelect,
}: TrackerGroupLanguage & {
  compact: boolean;
  dateEditMode?: boolean;
  isSelected?: boolean;
  canSelect?: boolean;
  onToggleSelect?: (itemId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: itemId,
    data: { type: "chip", currentStatus },
    disabled: dateEditMode,
  });

  if (dateEditMode && canSelect) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect?.(itemId);
        }}
        className={cn(
          "inline-flex items-center rounded border border-transparent bg-muted font-bold text-muted-foreground transition-[color,background-color,box-shadow,border-color] duration-150 hover:border-border hover:bg-accent hover:text-foreground",
          compact ? "px-3 py-1.5 text-[11px]" : "px-4 py-2 text-xs",
          dateEditMode && goLiveDate && (compact ? "px-3.5" : "px-4.5"),
          isSelected && "border-primary/40 bg-primary/10 text-foreground ring-2 ring-primary"
        )}
      >
        <ChipLabel code={code} goLiveDate={goLiveDate} dateEditMode={dateEditMode} />
      </button>
    );
  }

  return (
    <span
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={cn(
        "cursor-grab active:cursor-grabbing touch-none select-none",
        isDragging && "opacity-30"
      )}
    >
      <span
        className={cn(
          "inline-flex items-center rounded border border-transparent bg-muted font-bold text-muted-foreground transition-[color,background-color,box-shadow,border-color] duration-150 hover:border-border hover:bg-accent hover:text-foreground",
          compact ? "px-3 py-1.5 text-[11px]" : "px-4 py-2 text-xs",
          dateEditMode && goLiveDate && (compact ? "px-3.5" : "px-4.5"),
          isDragging && "border-primary/30 bg-primary/10 text-foreground shadow-sm"
        )}
      >
        <ChipLabel code={code} goLiveDate={goLiveDate} dateEditMode={dateEditMode} />
      </span>
    </span>
  );
}

/**
 * Nameplate card where the header is one drag handle (moves all chips in this
 * column) and each chip remains individually draggable.
 */
function DraggableNameplateCard({
  group,
  columnStatus,
  compact,
  dateEditMode,
  selectedItemIds,
  canEditGoLiveDate,
  onToggleNameplateSelect,
  onToggleItemSelect,
}: {
  group: TrackerGroup;
  columnStatus: ItemStatus;
  compact: boolean;
  dateEditMode?: boolean;
  selectedItemIds?: Set<string>;
  canEditGoLiveDate?: (itemId: string) => boolean;
  onToggleNameplateSelect?: (itemIds: string[]) => void;
  onToggleItemSelect?: (itemId: string) => void;
}) {
  const displayName = stripAudience(group.nameplate_name);
  const selectableIds = group.languages
    .map((l) => l.itemId)
    .filter((id) => canEditGoLiveDate?.(id) ?? false);
  const itemIds = group.languages.map((l) => l.itemId);
  const selectedCount = selectableIds.filter((id) =>
    selectedItemIds?.has(id)
  ).length;
  const allSelected =
    selectableIds.length > 0 && selectedCount === selectableIds.length;
  const someSelected = selectedCount > 0 && !allSelected;

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `card:${group.nameplate_id}:${columnStatus}`,
    data: {
      type: "card",
      itemIds,
      currentStatus: columnStatus as ItemStatus,
      nameplateName: displayName,
    },
    disabled: dateEditMode,
  });

  const handleCardClick = () => {
    if (dateEditMode && selectableIds.length > 0) {
      onToggleNameplateSelect?.(selectableIds);
    }
  };

  return (
    <div
      onClick={dateEditMode ? handleCardClick : undefined}
      className={cn(
        "rounded-lg border border-border bg-card flex flex-col transition-all duration-200 hover:border-primary hover:shadow-[0_4px_12px_rgba(0,0,0,0.05)]",
        isDragging && "opacity-30",
        dateEditMode && selectableIds.length > 0 && "cursor-pointer",
        dateEditMode &&
          allSelected &&
          "ring-2 ring-primary border-primary shadow-[0_4px_12px_rgba(0,0,0,0.05)]",
        dateEditMode && someSelected && "ring-1 ring-primary/50 border-primary/50"
      )}
    >
      {/* Full header is the drag handle — moves all chips in this column */}
      <div
        ref={dateEditMode ? undefined : setNodeRef}
        {...(dateEditMode ? {} : listeners)}
        {...(dateEditMode ? {} : attributes)}
        className={cn(
          "select-none px-4 pt-4 pb-2 flex items-center justify-between",
          !dateEditMode && "cursor-grab active:cursor-grabbing touch-none"
        )}
      >
        <p className="text-sm font-bold text-foreground">{displayName}</p>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {itemIds.length}
        </span>
      </div>
      {group.languages.length > 0 ? (
        <div className="px-4 pb-4 flex flex-wrap gap-1.5">
          {group.languages.map((lang) => (
            <DraggableChip
              key={lang.itemId}
              {...lang}
              compact={compact}
              dateEditMode={dateEditMode}
              isSelected={selectedItemIds?.has(lang.itemId)}
              canSelect={canEditGoLiveDate?.(lang.itemId)}
              onToggleSelect={onToggleItemSelect}
            />
          ))}
        </div>
      ) : (
        <p className="px-4 pb-4 text-xs text-muted-foreground">No languages assigned.</p>
      )}
    </div>
  );
}

function DroppableColumn({
  id,
  label,
  groups,
  emptyMessage,
  compact,
  showGoLiveEditor,
  onGoLiveDateSave,
  canEditGoLiveDate,
}: {
  id: ItemStatus;
  label: string;
  groups: TrackerGroup[];
  emptyMessage: string;
  compact: boolean;
  showGoLiveEditor?: boolean;
  onGoLiveDateSave?: (itemIds: string[], date: string) => Promise<void>;
  canEditGoLiveDate?: (itemId: string) => boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const count = groups.reduce((sum, g) => sum + g.languages.length, 0);

  const [dateEditActive, setDateEditActive] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [draftDate, setDraftDate] = useState(campaignTodayKey());
  const [dateSaving, setDateSaving] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  const startDateEdit = useCallback(() => {
    setDateEditActive(true);
    setSelectedItemIds(new Set());
    setDraftDate(campaignTodayKey());
    setDateError(null);
  }, []);

  const cancelDateEdit = useCallback(() => {
    setDateEditActive(false);
    setSelectedItemIds(new Set());
    setDateError(null);
  }, []);

  const toggleItemSelect = useCallback((itemId: string) => {
    if (!canEditGoLiveDate?.(itemId)) return;
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }, [canEditGoLiveDate]);

  const toggleNameplateSelect = useCallback(
    (itemIds: string[]) => {
      const selectable = itemIds.filter((id) => canEditGoLiveDate?.(id));
      if (selectable.length === 0) return;
      setSelectedItemIds((prev) => {
        const allSelected = selectable.every((id) => prev.has(id));
        const next = new Set(prev);
        if (allSelected) {
          for (const id of selectable) next.delete(id);
        } else {
          for (const id of selectable) next.add(id);
        }
        return next;
      });
    },
    [canEditGoLiveDate]
  );

  const saveSelectedDates = useCallback(async () => {
    if (!onGoLiveDateSave || selectedItemIds.size === 0 || !draftDate) return;
    setDateSaving(true);
    setDateError(null);
    try {
      await onGoLiveDateSave(Array.from(selectedItemIds), draftDate);
      setDateEditActive(false);
      setSelectedItemIds(new Set());
    } catch (err) {
      setDateError(err instanceof Error ? err.message : "Failed to save date.");
    } finally {
      setDateSaving(false);
    }
  }, [onGoLiveDateSave, selectedItemIds, draftDate]);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col gap-3 rounded-lg border border-border bg-card/60 p-3 shadow-sm transition-[background-color,box-shadow,border-color] duration-150",
        isOver &&
          !dateEditActive &&
          "border-primary/40 bg-primary/[0.04] shadow-md ring-2 ring-primary/30 ring-offset-2 ring-offset-background"
      )}
    >
      <div className="sticky top-[4.5rem] z-[1] -mx-1 flex flex-col gap-3 bg-card/95 px-1 pb-1 backdrop-blur-sm">
        <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border">
          <h2 className="text-base font-bold leading-none text-foreground">{label}</h2>
          <span className="rounded bg-muted px-2 py-0.5 text-xs font-bold leading-none text-muted-foreground">
            {count} items
          </span>
          {showGoLiveEditor &&
            onGoLiveDateSave &&
            canEditGoLiveDate &&
            !dateEditActive && (
              <GoLiveDateChangeButton onClick={startDateEdit} />
            )}
        </div>
        {showGoLiveEditor &&
          onGoLiveDateSave &&
          canEditGoLiveDate &&
          dateEditActive && (
            <GoLiveDateEditorPanel
              draftDate={draftDate}
              selectedCount={selectedItemIds.size}
              saving={dateSaving}
              error={dateError}
              onCancel={cancelDateEdit}
              onSave={() => {
                void saveSelectedDates();
              }}
              onDraftChange={setDraftDate}
            />
          )}
      </div>
      {groups.length === 0 ? (
        <EmptyState compact title={emptyMessage} description="Drag language chips here to update status." />
      ) : (
        <div className="flex flex-col gap-4">
          {groupByAudience(groups).map(({ audience, items }) => (
            <div key={audience ?? "__none__"} className="flex flex-col gap-2">
              {audience && (
                <p className="px-1 text-xs font-semibold tracking-wide text-muted-foreground">
                  {audience}
                </p>
              )}
              {items.map((g) => (
                <DraggableNameplateCard
                  key={g.nameplate_id}
                  group={g}
                  columnStatus={id}
                  compact={compact}
                  dateEditMode={dateEditActive}
                  selectedItemIds={selectedItemIds}
                  canEditGoLiveDate={canEditGoLiveDate}
                  onToggleNameplateSelect={toggleNameplateSelect}
                  onToggleItemSelect={toggleItemSelect}
                />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Sub-components (read-only)
// ---------------------------------------------------------------------------

function ReadOnlyNameplateCard({ group, compact }: { group: TrackerGroup; compact: boolean }) {
  const displayName = stripAudience(group.nameplate_name);
  return (
    <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-2 hover:border-primary transition-colors">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold text-foreground">{displayName}</p>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">{group.languages.length}</span>
      </div>
      {group.languages.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {group.languages.map((lang) => (
            <span key={lang.itemId} className={cn(
              "inline-flex items-center rounded bg-muted font-bold text-muted-foreground",
              compact ? "px-3 py-1.5 text-[11px]" : "px-4 py-2 text-xs"
            )}>
              {lang.code}
            </span>
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No languages assigned.</p>
      )}
    </div>
  );
}

function ReadOnlyColumn({
  label,
  groups,
  emptyMessage,
  compact,
}: {
  label: string;
  groups: TrackerGroup[];
  emptyMessage: string;
  compact: boolean;
}) {
  const count = groups.reduce((sum, g) => sum + g.languages.length, 0);
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card/60 p-3 shadow-sm">
      <div className="flex h-11 shrink-0 items-center gap-3 border-b border-border">
        <h2 className="text-base font-bold leading-none text-foreground">{label}</h2>
        <span className="rounded bg-muted px-2 py-0.5 text-xs font-bold leading-none text-muted-foreground">
          {count} items
        </span>
      </div>
      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByAudience(groups).map(({ audience, items }) => (
            <div key={audience ?? "__none__"} className="flex flex-col gap-2">
              {audience && (
                <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground px-1">
                  {audience}
                </p>
              )}
              {items.map((g) => (
                <ReadOnlyNameplateCard key={g.nameplate_id} group={g} compact={compact} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Switch-guard dialog (3 actions: Save / Discard / Stay)
// ---------------------------------------------------------------------------

function SwitchGuardDialog({
  open,
  region,
  tactic,
  isSaving,
  saveError,
  onSave,
  onDiscard,
  onStay,
}: {
  open: boolean;
  region: string;
  tactic: string;
  isSaving: boolean;
  saveError: string | null;
  onSave: () => void;
  onDiscard: () => void;
  onStay: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onStay(); }}>
      <DialogContent showCloseButton={false} className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Unsaved changes</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          You have unsaved changes for{" "}
          <span className="font-medium">
            {region} / {tactic}
          </span>
          . What would you like to do?
        </p>
        {saveError && (
          <p className="text-sm text-destructive">{saveError}</p>
        )}
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button size="sm" onClick={onSave} disabled={isSaving} className="w-full">
            {isSaving ? "Saving\u2026" : "Save Changes"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={onDiscard}
            disabled={isSaving}
            className="w-full"
          >
            Discard Changes
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onStay}
            disabled={isSaving}
            className="w-full"
          >
            Stay
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Main component props
// ---------------------------------------------------------------------------

export type CampaignTypeLink = {
  name: string;
  href: string;
};

type Props = {
  campaignName: string;
  campaignId: string;
  userRole: Role;
  campaignStatus: CampaignStatus;
  structures: StructureData[];
  allTrackerItems: TrackerItem[];
  nameplateNames: Record<string, string>;
  languageCodes: Record<string, string>;
  /** Name of the campaign type this campaign belongs to. */
  campaignTypeName: string;
  /** All active campaign types with a link to their latest campaign. */
  campaignTypeLinks: CampaignTypeLink[];
  /**
   * Maps leaf region names to their parent group name (or null if top-level).
   * e.g. { "OTDA": "CEN", "SWOTDA": "CEN", "ATL": null }
   */
  regionParents: Record<string, string | null>;
};

/**
 * Single-page tracker workspace.
 *
 * Region and tactic selection is client-side state — no navigation occurs.
 * Tracker items are filtered in memory from the full campaign set that the
 * server fetched once. Batch-save, history, DnD, and nav-guard logic are
 * identical to the previous TrackerBoard implementation.
 */
export function TrackerWorkspace({
  campaignName,
  campaignId,
  userRole,
  campaignStatus,
  structures,
  allTrackerItems,
  nameplateNames,
  languageCodes,
  campaignTypeName: _campaignTypeName,
  campaignTypeLinks,
  regionParents,
}: Props) {
  const router = useRouter();
  const navigateWithProgress = useNavigateWithProgress();
  const isReadOnly = isCampaignTrackerReadOnly(campaignStatus);

  // ── Region / Tactic selection ──────────────────────────────────────────────

  // Build ordered top-level navigation items from structures + regionParents.
  // A "group" item is a named parent region (e.g. "CEN") that contains sub-regions.
  // A "leaf" item is a region with no parent that appears directly at level 1.
  const { topLevelItems, groupToLeaves } = useMemo(() => {
    const groupToLeaves = new Map<string, string[]>();
    const seenTopLevel = new Set<string>();
    const topLevelItems: { name: string; isGroup: boolean }[] = [];

    for (const s of structures) {
      const parent = regionParents[s.region] ?? null;
      if (parent) {
        if (!groupToLeaves.has(parent)) groupToLeaves.set(parent, []);
        if (!groupToLeaves.get(parent)!.includes(s.region))
          groupToLeaves.get(parent)!.push(s.region);
        if (!seenTopLevel.has(parent)) {
          seenTopLevel.add(parent);
          topLevelItems.push({ name: parent, isGroup: true });
        }
      } else {
        if (!seenTopLevel.has(s.region)) {
          seenTopLevel.add(s.region);
          topLevelItems.push({ name: s.region, isGroup: false });
        }
      }
    }

    return { topLevelItems, groupToLeaves };
  }, [structures, regionParents]);

  const [selectedRegion, setSelectedRegion] = useState<string>(() => {
    // Pick the first leaf region in appearance order from structures
    const firstStruct = structures[0];
    return firstStruct?.region ?? "";
  });

  // Derived: which top-level group (if any) contains the selected leaf region
  const selectedGroup = regionParents[selectedRegion] ?? null;

  // Sub-regions shown when a group is selected at level 1
  const subRegionsForGroup = useMemo(
    () => (selectedGroup ? (groupToLeaves.get(selectedGroup) ?? []) : []),
    [selectedGroup, groupToLeaves]
  );

  // One entry per unique tacticId in the selected region (de-duplicates Social variants).
  const tacticsForRegion = useMemo(() => {
    const seen = new Set<string>();
    const out: StructureData[] = [];
    for (const s of structures) {
      if (s.region !== selectedRegion) continue;
      if (!seen.has(s.tacticId)) {
        seen.add(s.tacticId);
        out.push(s);
      }
    }
    return out.sort((a, b) => a.tacticName.localeCompare(b.tacticName));
  }, [structures, selectedRegion]);

  const [selectedTacticId, setSelectedTacticId] = useState<string>(() => {
    const firstStruct = structures[0];
    return resolveTacticForRegion(
      structures,
      firstStruct?.region ?? "",
      ""
    );
  });

  // All structures for the selected (region, tactic) — includes every variant.
  const currentStructures = useMemo(
    () =>
      structures.filter(
        (s) => s.region === selectedRegion && s.tacticId === selectedTacticId
      ),
    [structures, selectedRegion, selectedTacticId]
  );

  // Keep a single-structure alias for callers that only need one (still works
  // for non-Social tactics where there is always exactly one structure).
  const currentStructure = currentStructures[0] ?? null;

  // ── Filtered items (in-memory, no DB call) ────────────────────────────────
  // Union all variant structures for the current (region, tactic) so Social
  // items from Regular/Animated/Video/Carousel appear together in one board.

  const filteredItems = useMemo(() => {
    if (currentStructures.length === 0) return [];
    const ids = new Set(currentStructures.map((s) => s.id));
    return allTrackerItems.filter((item) => ids.has(item.campaign_structure_id));
  }, [allTrackerItems, currentStructures]);

  // ── Campaign-wide progress (server state — not filtered, not overridden) ───

  const campaignTotal = allTrackerItems.length;
  const campaignLive = useMemo(
    () => allTrackerItems.filter((i) => i.status === "live").length,
    [allTrackerItems]
  );
  const campaignPending = campaignTotal - campaignLive;
  const campaignProgress =
    campaignTotal > 0 ? Math.round((campaignLive / campaignTotal) * 100) : 0;

  // ── Batch-update state ────────────────────────────────────────────────────

  const [statusOverrides, setStatusOverrides] = useState<
    Map<string, ItemStatus>
  >(new Map());
  const [goLiveDateOverrides, setGoLiveDateOverrides] = useState<
    Map<string, string | null>
  >(new Map());
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Stores the target href when a nav-away is requested while dirty.
  // null = dialog closed.
  const [confirmNavHref, setConfirmNavHref] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  // ── Switch-guard state ────────────────────────────────────────────────────

  const [pendingSwitch, setPendingSwitch] = useState<PendingSwitch | null>(null);

  const isDirty = statusOverrides.size > 0;

  // Name of the currently selected tactic (for the switch-guard dialog).
  const currentTacticName = useMemo(
    () =>
      tacticsForRegion.find((s) => s.tacticId === selectedTacticId)
        ?.tacticName ?? "",
    [tacticsForRegion, selectedTacticId]
  );

  // ── Social tactic detection ───────────────────────────────────────────────

  const isSocial = currentStructure?.tacticName === "Social";

  // Server-state map for the current view (used to detect override reversion).
  const originalStatus = useMemo(() => {
    const map = new Map<string, ItemStatus>();
    for (const item of filteredItems) {
      map.set(item.id, item.status as ItemStatus);
    }
    return map;
  }, [filteredItems]);

  // Flatten + apply overrides.
  const allFlatItems = useMemo<FlatItem[]>(
    () =>
      filteredItems.map((item) => ({
        itemId: item.id,
        code: languageCodes[item.language_id] ?? item.language_id,
        currentStatus: item.status as ItemStatus,
        nameplate_id: item.nameplate_id,
        nameplate_name: nameplateNames[item.nameplate_id] ?? item.nameplate_id,
        status:
          statusOverrides.get(item.id) ?? (item.status as ItemStatus),
        goLiveDate: goLiveDateOverrides.has(item.id)
          ? (goLiveDateOverrides.get(item.id) ?? null)
          : (item.go_live_date ?? null),
      })),
    [
      filteredItems,
      statusOverrides,
      goLiveDateOverrides,
      nameplateNames,
      languageCodes,
    ]
  );

  const displayPendingGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "pending")),
    [allFlatItems]
  );
  const displayApprovalGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "approval_pending")),
    [allFlatItems]
  );
  const displayLiveGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "live")),
    [allFlatItems]
  );

  // Progress reflects local overrides (projected outcome).
  const totalItems = filteredItems.length;
  const liveCount = allFlatItems.filter((i) => i.status === "live").length;
  const progress =
    totalItems > 0 ? Math.round((liveCount / totalItems) * 100) : 0;

  // ── Effects ───────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  // Sidebar (and other) navigations honor the same unsaved-changes guard.
  useEffect(() => {
    setNavigationGuard((href) => {
      if (isDirty) {
        setConfirmNavHref(href);
        return false;
      }
      return true;
    });
    return () => setNavigationGuard(null);
  }, [isDirty]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleNavClick(href: string) {
    if (isDirty) {
      setConfirmNavHref(href);
    } else {
      navigateWithProgress(href);
    }
  }

  function handleHomeClick() {
    handleNavClick("/");
  }

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const data = event.active.data.current;
      if (data?.type === "card") {
        setActiveDrag({
          type: "card",
          name: data.nameplateName as string,
          count: (data.itemIds as string[]).length,
        });
      } else {
        const item = allFlatItems.find((i) => i.itemId === event.active.id);
        setActiveDrag(item ? { type: "chip", code: item.code } : null);
      }
    },
    [allFlatItems]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveDrag(null);
      if (!over) return;
      const targetStatus = over.id as ItemStatus;
      const data = active.data.current;

      if (data?.type === "card") {
        const { itemIds, currentStatus } = data as {
          type: "card";
          itemIds: string[];
          currentStatus: ItemStatus;
        };
        if (currentStatus === targetStatus) return;
        setStatusOverrides((prev) => {
          const next = new Map(prev);
          for (const id of itemIds) {
            if (originalStatus.get(id) === targetStatus) {
              next.delete(id); // reverts to server state
            } else {
              next.set(id, targetStatus);
            }
          }
          return next;
        });
      } else {
        const itemId = active.id as string;
        const currentStatus = data?.currentStatus as ItemStatus | undefined;
        if (currentStatus === targetStatus) return;
        setStatusOverrides((prev) => {
          const next = new Map(prev);
          if (originalStatus.get(itemId) === targetStatus) {
            next.delete(itemId);
          } else {
            next.set(itemId, targetStatus);
          }
          return next;
        });
      }
    },
    [originalStatus]
  );

  const handleGoLiveDateSave = useCallback(
    async (itemIds: string[], date: string) => {
      const supabase = createClient();
      const { error } = await supabase
        .from("campaign_tracker_items")
        .update({ go_live_date: date })
        .in("id", itemIds);
      if (error) {
        console.error("[tracker goLiveDateSave] failed:", {
          itemIds,
          date,
          error,
        });
        throw new Error(formatPostgrestError(error));
      }
      setGoLiveDateOverrides((prev) => {
        const next = new Map(prev);
        for (const id of itemIds) next.set(id, date);
        return next;
      });
    },
    []
  );

  const canEditGoLiveDate = useCallback(
    (itemId: string) => originalStatus.get(itemId) === "live",
    [originalStatus]
  );

  // Returns true if ALL overrides saved successfully (used by switch-guard).
  const executeSave = useCallback(async (): Promise<boolean> => {
    if (statusOverrides.size === 0) return true;
    setIsSaving(true);
    setSaveError(null);
    const supabase = createClient();
    const entries = Array.from(statusOverrides.entries());
    const today = campaignTodayKey();
    const results = await Promise.all(
      entries.map(([id, status]) => {
        const orig = originalStatus.get(id);
        const patch: { status: ItemStatus; go_live_date?: string | null } = {
          status,
        };
        if (status === "live" && orig !== "live") {
          patch.go_live_date = today;
        } else if (status !== "live" && orig === "live") {
          patch.go_live_date = null;
        }
        return supabase
          .from("campaign_tracker_items")
          .update(patch)
          .eq("id", id)
          .then((r) => ({ id, status, patch, error: r.error }));
      })
    );
    const succeeded = results.filter((r) => !r.error);
    const failed = results.filter((r) => r.error);
    if (failed.length > 0) {
      console.error("[tracker executeSave] failed updates:", failed);
    }
    if (succeeded.length > 0) {
      setStatusOverrides((prev) => {
        const next = new Map(prev);
        for (const s of succeeded) next.delete(s.id);
        return next;
      });
      setGoLiveDateOverrides((prev) => {
        const next = new Map(prev);
        for (const s of succeeded) {
          const orig = originalStatus.get(s.id);
          if (s.status === "live" && orig !== "live") {
            next.set(s.id, today);
          } else if (s.status !== "live" && orig === "live") {
            next.delete(s.id);
          }
        }
        return next;
      });
    }
    if (failed.length > 0) {
      for (const f of failed) {
        console.error("[tracker executeSave] failed update:", formatPostgrestError(f.error!));
      }
      const messages = [...new Set(failed.map((r) => humanizeSaveError(r.error!)))];
      setSaveError(
        `${failed.length} item${failed.length !== 1 ? "s" : ""} failed to save. ${messages.join(" ")}`
      );
      toast.error("Some changes couldn’t be saved");
    }
    setIsSaving(false);
    if (succeeded.length > 0) {
      toast.success(
        `Updated ${succeeded.length} item${succeeded.length !== 1 ? "s" : ""}`
      );
      router.refresh();
    }
    return failed.length === 0;
  }, [statusOverrides, originalStatus, router]);

  // ── Switch-guard helpers ──────────────────────────────────────────────────

  function applyPendingSwitch(ps: PendingSwitch) {
    if (ps.type === "region") {
      setSelectedRegion(ps.value);
      setSelectedTacticId((current) =>
        resolveTacticForRegion(structures, ps.value, current)
      );
    } else {
      setSelectedTacticId(ps.value);
    }
  }

  function trySetRegion(region: string) {
    if (region === selectedRegion) return;
    if (isDirty) {
      setPendingSwitch({ type: "region", value: region });
    } else {
      setSelectedRegion(region);
      setSelectedTacticId((current) =>
        resolveTacticForRegion(structures, region, current)
      );
    }
  }

  /** Handle clicking a top-level item (group or direct leaf). */
  function trySetTopLevel(item: { name: string; isGroup: boolean }) {
    if (item.isGroup) {
      // Auto-select the first sub-region of the group
      const firstLeaf = (groupToLeaves.get(item.name) ?? [])[0];
      if (firstLeaf) trySetRegion(firstLeaf);
    } else {
      trySetRegion(item.name);
    }
  }

  function trySetTacticId(tacticId: string) {
    if (tacticId === selectedTacticId) return;
    if (isDirty) {
      setPendingSwitch({ type: "tactic", value: tacticId });
    } else {
      setSelectedTacticId(tacticId);
    }
  }

  async function handleSwitchSave() {
    const ps = pendingSwitch;
    if (!ps) return;
    const allSucceeded = await executeSave();
    if (allSucceeded) {
      applyPendingSwitch(ps);
      setPendingSwitch(null);
      setSaveError(null);
    }
  }

  function handleSwitchDiscard() {
    const ps = pendingSwitch;
    if (!ps) return;
    setStatusOverrides(new Map());
    setSaveError(null);
    setPendingSwitch(null);
    applyPendingSwitch(ps);
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Tracker"
        actions={
          <>
            {userRole === "admin" && (
              <CampaignStatusSelector
                campaignId={campaignId}
                currentStatus={campaignStatus}
              />
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setHistoryOpen(true)}
              className="border-border text-muted-foreground hover:text-foreground shrink-0"
            >
              History
            </Button>
            {!isReadOnly && isDirty && (
              <Button
                size="sm"
                onClick={() => {
                  void executeSave();
                }}
                disabled={isSaving}
              >
                {isSaving ? "Saving\u2026" : `Update (${statusOverrides.size})`}
              </Button>
            )}
          </>
        }
      />

      <div className="mx-auto flex max-w-[1600px] flex-col gap-4 px-8 py-5">

      {/* ── Compact filter toolbar (region / tactic — campaign type is in sidebar) */}
      {topLevelItems.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground">
                Region
              </span>
              <div className="flex flex-wrap gap-2">
                {topLevelItems.map((item) => {
                  const isActive = item.isGroup
                    ? selectedGroup === item.name
                    : selectedRegion === item.name;
                  return (
                    <button
                      key={item.name}
                      onClick={() => trySetTopLevel(item)}
                      className={filterButtonVariants({ active: isActive })}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {selectedGroup && subRegionsForGroup.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold tracking-wide text-muted-foreground">
                  Sub Region
                </span>
                <div className="flex flex-wrap gap-2">
                  {subRegionsForGroup.map((sub) => (
                    <button
                      key={sub}
                      onClick={() => trySetRegion(sub)}
                      className={filterButtonVariants({
                        active: selectedRegion === sub,
                      })}
                    >
                      {sub}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground">
                Tactic
              </span>
              <div className="flex flex-wrap gap-2">
                {tacticsForRegion.map((s) => (
                  <button
                    key={s.tacticId}
                    onClick={() => trySetTacticId(s.tacticId)}
                    className={filterButtonVariants({
                      active: selectedTacticId === s.tacticId,
                    })}
                  >
                    {s.tacticName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {isReadOnly && (
        <InlineAlert variant="info">
          This campaign is{" "}
          <span className="font-semibold">Archived</span>. The tracker is
          read-only.
        </InlineAlert>
      )}
      {campaignStatus === "locked" && !isReadOnly && (
        <InlineAlert variant="info">
          This campaign is <span className="font-semibold">Inactive</span> and
          is hidden from Dashboard totals. Tracker editing remains available.
        </InlineAlert>
      )}

      {!isReadOnly && isDirty && (
        <InlineAlert variant="warning">
          {statusOverrides.size} unsaved change
          {statusOverrides.size !== 1 ? "s" : ""} — click{" "}
          <strong>Update</strong> to save.
        </InlineAlert>
      )}

      {saveError && !pendingSwitch && (
        <InlineAlert variant="error">{saveError}</InlineAlert>
      )}

      {structures.length === 0 && (
        <EmptyState
          title="No structures found"
          description="Configure campaign structure in Campaign Builder, then return here to track creatives."
        />
      )}

      {currentStructure && filteredItems.length === 0 && (
        <EmptyState
          title="No items generated yet"
          description="Generate tracker items from the campaign structure to start moving languages Pending → Live."
        />
      )}

      {/* ── Tracker columns ──────────────────────────────────────────────── */}
      {currentStructure && filteredItems.length > 0 &&
        (isReadOnly ? (
          <div className={cn("grid gap-8", isSocial ? "grid-cols-3" : "grid-cols-2")}>
            <ReadOnlyColumn
              label="Pending"
              groups={displayPendingGroups}
              emptyMessage="No pending items."
              compact={isSocial}
            />
            {isSocial && (
              <ReadOnlyColumn
                label="Approval Pending"
                groups={displayApprovalGroups}
                emptyMessage="No approval pending items."
                compact={isSocial}
              />
            )}
            <ReadOnlyColumn
              label="Live"
              groups={displayLiveGroups}
              emptyMessage="Nothing live yet."
              compact={isSocial}
            />
          </div>
        ) : (
          <DndContext id="tracker-workspace-dnd" onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className={cn("grid gap-8", isSocial ? "grid-cols-3" : "grid-cols-2")}>
              <DroppableColumn
                id="pending"
                label="Pending"
                groups={displayPendingGroups}
                emptyMessage="All items are live."
                compact={isSocial}
              />
              {isSocial && (
                <DroppableColumn
                  id="approval_pending"
                  label="Approval Pending"
                  groups={displayApprovalGroups}
                  emptyMessage="No approval pending items."
                  compact={isSocial}
                />
              )}
              <DroppableColumn
                id="live"
                label="Live"
                groups={displayLiveGroups}
                emptyMessage="Nothing live yet."
                compact={isSocial}
                showGoLiveEditor
                onGoLiveDateSave={handleGoLiveDateSave}
                canEditGoLiveDate={canEditGoLiveDate}
              />
            </div>
            <DragOverlay dropAnimation={null}>
              {activeDrag?.type === "card" ? (
                <div className="rounded-lg border border-border bg-card px-4 py-3 shadow-lg cursor-grabbing opacity-90">
                  <p className="text-sm font-bold text-foreground">{activeDrag.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{activeDrag.count} items</p>
                </div>
              ) : activeDrag?.type === "chip" ? (
                <span className="inline-flex items-center rounded bg-muted px-3.5 py-1.5 text-xs font-bold text-muted-foreground cursor-grabbing">
                  {activeDrag.code}
                </span>
              ) : null}
            </DragOverlay>
          </DndContext>
        ))}

      {/* ── Dialogs ──────────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={confirmNavHref !== null}
        message="You have unsaved changes. If you leave now, your changes will be lost."
        onConfirm={() => {
          if (confirmNavHref) {
            navigateWithProgress(confirmNavHref, { bypassGuard: true });
          }
          setConfirmNavHref(null);
        }}
        onCancel={() => setConfirmNavHref(null)}
      />
      <SwitchGuardDialog
        open={pendingSwitch !== null}
        region={selectedRegion}
        tactic={currentTacticName}
        isSaving={isSaving}
        saveError={saveError}
        onSave={() => { void handleSwitchSave(); }}
        onDiscard={handleSwitchDiscard}
        onStay={() => setPendingSwitch(null)}
      />
      <HistoryModal
        campaignId={campaignId}
        campaignTypeOptions={campaignTypeLinks.map((link) => link.name)}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
      />
      </div>
    </div>
  );
}
