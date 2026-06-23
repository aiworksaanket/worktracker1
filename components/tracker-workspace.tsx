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

import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { LanguageChip } from "@/components/language-chip";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HistoryModal } from "@/components/history-modal";
import { CampaignStatusSelector } from "@/components/campaign-status-selector";
import type { CampaignStatus, Role, TrackerItem } from "@/types/database";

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
  nameplateIds: string[];
  languageIds: string[];
};

// ---------------------------------------------------------------------------
// Internal types
// ---------------------------------------------------------------------------

type TrackerGroupLanguage = {
  code: string;
  itemId: string;
  currentStatus: "pending" | "live";
};

type TrackerGroup = {
  nameplate_id: string;
  nameplate_name: string;
  languages: TrackerGroupLanguage[];
};

type FlatItem = TrackerGroupLanguage & {
  nameplate_id: string;
  nameplate_name: string;
  status: "pending" | "live";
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
    });
  }
  return Array.from(map.entries()).map(([nameplate_id, { name, langs }]) => ({
    nameplate_id,
    nameplate_name: name,
    languages: langs.sort((a, b) => a.code.localeCompare(b.code)),
  }));
}

// ---------------------------------------------------------------------------
// Sub-components (DnD)
// ---------------------------------------------------------------------------

function DraggableChip({ itemId, code, currentStatus }: TrackerGroupLanguage) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: itemId,
    data: { type: "chip", currentStatus },
  });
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
      <LanguageChip code={code} />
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
}: {
  group: TrackerGroup;
  columnStatus: "pending" | "live";
}) {
  const displayName = stripAudience(group.nameplate_name);
  const itemIds = group.languages.map((l) => l.itemId);

  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `card:${group.nameplate_id}:${columnStatus}`,
    data: { type: "card", itemIds, currentStatus: columnStatus, nameplateName: displayName },
  });

  return (
    <div
      className={cn(
        "rounded-lg border bg-card flex flex-col",
        isDragging && "opacity-30"
      )}
    >
      {/* Draggable header — grabbing this moves all chips in this column */}
      <div
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        className="cursor-grab active:cursor-grabbing select-none px-4 pt-4 pb-2 flex items-center justify-between"
      >
        <p className="text-sm font-semibold">{displayName}</p>
        <span className="text-xs tabular-nums text-muted-foreground">{itemIds.length}</span>
      </div>
      {/* Individual chips */}
      {group.languages.length > 0 ? (
        <div className="px-4 pb-4 flex flex-wrap gap-1.5">
          {group.languages.map((lang) => (
            <DraggableChip key={lang.itemId} {...lang} />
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
}: {
  id: "pending" | "live";
  label: string;
  groups: TrackerGroup[];
  emptyMessage: string;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const count = groups.reduce((sum, g) => sum + g.languages.length, 0);
  return (
    <div
      ref={setNodeRef}
      className={cn(
        "flex flex-col gap-3 rounded-xl p-3 transition-colors",
        isOver && "bg-muted/60 ring-2 ring-primary ring-offset-2"
      )}
    >
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-semibold">{label}</h2>
        <span className="text-sm text-muted-foreground">{count} items</span>
      </div>
      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByAudience(groups).map(({ audience, items }) => (
            <div key={audience ?? "__none__"} className="flex flex-col gap-2">
              {audience && (
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">
                  {audience}
                </p>
              )}
              {items.map((g) => (
                <DraggableNameplateCard
                  key={g.nameplate_id}
                  group={g}
                  columnStatus={id}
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

function ReadOnlyNameplateCard({ group }: { group: TrackerGroup }) {
  const displayName = stripAudience(group.nameplate_name);
  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col gap-2">
      <p className="text-sm font-semibold">{displayName}</p>
      {group.languages.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {group.languages.map((lang) => (
            <LanguageChip key={lang.itemId} code={lang.code} />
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
}: {
  label: string;
  groups: TrackerGroup[];
  emptyMessage: string;
}) {
  const count = groups.reduce((sum, g) => sum + g.languages.length, 0);
  return (
    <div className="flex flex-col gap-3 rounded-xl p-3">
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-semibold">{label}</h2>
        <span className="text-sm text-muted-foreground">{count} items</span>
      </div>
      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          {emptyMessage}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {groupByAudience(groups).map(({ audience, items }) => (
            <div key={audience ?? "__none__"} className="flex flex-col gap-2">
              {audience && (
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">
                  {audience}
                </p>
              )}
              {items.map((g) => (
                <ReadOnlyNameplateCard key={g.nameplate_id} group={g} />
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

type Props = {
  campaignName: string;
  campaignId: string;
  userRole: Role;
  campaignStatus: CampaignStatus;
  structures: StructureData[];
  allTrackerItems: TrackerItem[];
  nameplateNames: Record<string, string>;
  languageCodes: Record<string, string>;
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
}: Props) {
  const router = useRouter();
  const isReadOnly = campaignStatus !== "active";

  // ── Region / Tactic selection ──────────────────────────────────────────────

  const regions = useMemo(
    () => [...new Set(structures.map((s) => s.region))].sort(),
    [structures]
  );

  const [selectedRegion, setSelectedRegion] = useState<string>(
    () => ([...new Set(structures.map((s) => s.region))].sort())[0] ?? ""
  );

  const tacticsForRegion = useMemo(
    () =>
      structures
        .filter((s) => s.region === selectedRegion)
        .sort((a, b) => a.tacticName.localeCompare(b.tacticName)),
    [structures, selectedRegion]
  );

  const [selectedTacticId, setSelectedTacticId] = useState<string>(() => {
    const firstRegion =
      ([...new Set(structures.map((s) => s.region))].sort())[0] ?? "";
    return (
      structures
        .filter((s) => s.region === firstRegion)
        .sort((a, b) => a.tacticName.localeCompare(b.tacticName))[0]
        ?.tacticId ?? ""
    );
  });

  // When region changes, reset to first tactic in the new region.
  // `structures` is intentionally omitted from deps — the effect should only
  // fire on region change, not when router.refresh() produces a new array ref.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    const first = structures
      .filter((s) => s.region === selectedRegion)
      .sort((a, b) => a.tacticName.localeCompare(b.tacticName))[0];
    setSelectedTacticId(first?.tacticId ?? "");
  }, [selectedRegion]);

  const currentStructure = useMemo(
    () =>
      structures.find(
        (s) => s.region === selectedRegion && s.tacticId === selectedTacticId
      ) ?? null,
    [structures, selectedRegion, selectedTacticId]
  );

  // ── Filtered items (in-memory, no DB call) ────────────────────────────────

  const filteredItems = useMemo(() => {
    if (!currentStructure) return [];
    return allTrackerItems.filter(
      (item) => item.campaign_structure_id === currentStructure.id
    );
  }, [allTrackerItems, currentStructure]);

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
    Map<string, "pending" | "live">
  >(new Map());
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmNav, setConfirmNav] = useState(false);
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

  // Server-state map for the current view (used to detect override reversion).
  const originalStatus = useMemo(() => {
    const map = new Map<string, "pending" | "live">();
    for (const item of filteredItems) {
      map.set(item.id, item.status as "pending" | "live");
    }
    return map;
  }, [filteredItems]);

  // Flatten + apply overrides.
  const allFlatItems = useMemo<FlatItem[]>(
    () =>
      filteredItems.map((item) => ({
        itemId: item.id,
        code: languageCodes[item.language_id] ?? item.language_id,
        currentStatus: item.status as "pending" | "live",
        nameplate_id: item.nameplate_id,
        nameplate_name: nameplateNames[item.nameplate_id] ?? item.nameplate_id,
        status:
          statusOverrides.get(item.id) ?? (item.status as "pending" | "live"),
      })),
    [filteredItems, statusOverrides, nameplateNames, languageCodes]
  );

  const displayPendingGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "pending")),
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

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleHomeClick() {
    if (isDirty) {
      setConfirmNav(true);
    } else {
      router.push("/");
    }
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
      const targetStatus = over.id as "pending" | "live";
      const data = active.data.current;

      if (data?.type === "card") {
        const { itemIds, currentStatus } = data as {
          type: "card";
          itemIds: string[];
          currentStatus: "pending" | "live";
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
        const currentStatus = data?.currentStatus as "pending" | "live" | undefined;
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

  // Returns true if ALL overrides saved successfully (used by switch-guard).
  const executeSave = useCallback(async (): Promise<boolean> => {
    if (statusOverrides.size === 0) return true;
    setIsSaving(true);
    setSaveError(null);
    const supabase = createClient();
    const entries = Array.from(statusOverrides.entries());
    const results = await Promise.all(
      entries.map(([id, status]) =>
        supabase
          .from("campaign_tracker_items")
          .update({ status })
          .eq("id", id)
          .then((r) => ({ id, error: r.error }))
      )
    );
    const succeeded = results.filter((r) => !r.error);
    const failed = results.filter((r) => r.error);
    if (succeeded.length > 0) {
      setStatusOverrides((prev) => {
        const next = new Map(prev);
        for (const s of succeeded) next.delete(s.id);
        return next;
      });
    }
    if (failed.length > 0) {
      setSaveError(
        `${failed.length} item${
          failed.length !== 1 ? "s" : ""
        } failed to save. Please try again.`
      );
    }
    setIsSaving(false);
    if (succeeded.length > 0) router.refresh();
    return failed.length === 0;
  }, [statusOverrides, router]);

  // ── Switch-guard helpers ──────────────────────────────────────────────────

  function applyPendingSwitch(ps: PendingSwitch) {
    if (ps.type === "region") setSelectedRegion(ps.value);
    else setSelectedTacticId(ps.value);
  }

  function trySetRegion(region: string) {
    if (region === selectedRegion) return;
    if (isDirty) {
      setPendingSwitch({ type: "region", value: region });
    } else {
      setSelectedRegion(region);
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
    <div className="mx-auto max-w-5xl px-4 py-6 flex flex-col gap-5">

      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-2xl font-semibold">{campaignName}</h1>
          <span className="text-xs capitalize text-muted-foreground">{campaignStatus}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0 pt-1">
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
          >
            History
          </Button>
          {!isReadOnly && isDirty && (
            <Button
              size="sm"
              onClick={() => { void executeSave(); }}
              disabled={isSaving}
            >
              {isSaving ? "Saving\u2026" : `Update (${statusOverrides.size})`}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handleHomeClick}>
            ← Home
          </Button>
        </div>
      </div>

      {/* ── Campaign-wide progress ────────────────────────────────────── */}
      <div className="rounded-xl border bg-card p-4 flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${campaignProgress}%` }}
            />
          </div>
          <span className="text-sm font-semibold tabular-nums shrink-0">
            {campaignProgress}%
          </span>
        </div>
        <div className="flex gap-5 text-sm">
          <span>
            <strong className="tabular-nums">{campaignTotal}</strong>{" "}
            <span className="text-muted-foreground">total</span>
          </span>
          <span>
            <strong className="tabular-nums">{campaignLive}</strong>{" "}
            <span className="text-muted-foreground">live</span>
          </span>
          <span>
            <strong className="tabular-nums">{campaignPending}</strong>{" "}
            <span className="text-muted-foreground">pending</span>
          </span>
        </div>
      </div>

      {/* ── Region selector ────────────────────────────────────────────── */}
      {regions.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Region
            </p>
            <div className="flex flex-wrap gap-2">
              {regions.map((region) => (
                <button
                  key={region}
                  onClick={() => trySetRegion(region)}
                  className={cn(
                    "rounded-lg border px-4 py-1.5 text-sm font-medium transition-colors",
                    selectedRegion === region
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:bg-muted border-border"
                  )}
                >
                  {region}
                </button>
              ))}
            </div>
          </div>

          {/* ── Tactic selector ─────────────────────────────────────────── */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Tactic
            </p>
            <div className="flex flex-wrap gap-2">
              {tacticsForRegion.map((s) => (
                <button
                  key={s.tacticId}
                  onClick={() => trySetTacticId(s.tacticId)}
                  className={cn(
                    "rounded-lg border px-4 py-1.5 text-sm font-medium transition-colors",
                    selectedTacticId === s.tacticId
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:bg-muted border-border"
                  )}
                >
                  {s.tacticName}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ── Per-tactic progress bar ──────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary/70 transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground shrink-0">
          {liveCount} / {totalItems} live — selected tactic
        </span>
      </div>

      {/* ── Banners ──────────────────────────────────────────────────────── */}
      {isReadOnly && (
        <div className="rounded-lg border bg-muted px-4 py-2">
          <p className="text-sm text-muted-foreground">
            This campaign is{" "}
            <span className="font-medium capitalize">{campaignStatus}</span>.
            The tracker is read-only.
          </p>
        </div>
      )}

      {!isReadOnly && isDirty && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 dark:border-amber-800 dark:bg-amber-950/30">
          <p className="text-sm text-amber-700 dark:text-amber-400">
            {statusOverrides.size} unsaved change
            {statusOverrides.size !== 1 ? "s" : ""} — click{" "}
            <strong>Update</strong> to save.
          </p>
        </div>
      )}

      {saveError && !pendingSwitch && (
        <p className="text-sm text-destructive">{saveError}</p>
      )}

      {/* ── No structures ────────────────────────────────────────────────── */}
      {structures.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No structures found. Add structures to begin tracking.
        </p>
      )}

      {/* ── No items generated ───────────────────────────────────────────── */}
      {currentStructure && filteredItems.length === 0 && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No items generated yet.
        </p>
      )}

      {/* ── Tracker columns ──────────────────────────────────────────────── */}
      {currentStructure && filteredItems.length > 0 &&
        (isReadOnly ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <ReadOnlyColumn
              label="Pending"
              groups={displayPendingGroups}
              emptyMessage="No pending items."
            />
            <ReadOnlyColumn
              label="Live"
              groups={displayLiveGroups}
              emptyMessage="Nothing live yet."
            />
          </div>
        ) : (
          <DndContext id="tracker-workspace-dnd" onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <DroppableColumn
                id="pending"
                label="Pending"
                groups={displayPendingGroups}
                emptyMessage="All items are live."
              />
              <DroppableColumn
                id="live"
                label="Live"
                groups={displayLiveGroups}
                emptyMessage="Nothing live yet."
              />
            </div>
            <DragOverlay dropAnimation={null}>
              {activeDrag?.type === "card" ? (
                <div className="rounded-lg border bg-card px-4 py-3 shadow-lg cursor-grabbing opacity-90">
                  <p className="text-sm font-semibold">{activeDrag.name}</p>
                  <p className="text-xs text-muted-foreground">{activeDrag.count} items</p>
                </div>
              ) : activeDrag?.type === "chip" ? (
                <span className="cursor-grabbing">
                  <LanguageChip code={activeDrag.code} />
                </span>
              ) : null}
            </DragOverlay>
          </DndContext>
        ))}

      {/* ── Dialogs ──────────────────────────────────────────────────────── */}
      <ConfirmDialog
        open={confirmNav}
        message="You have unsaved changes. If you leave now, your changes will be lost."
        onConfirm={() => router.push("/")}
        onCancel={() => setConfirmNav(false)}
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
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
      />
    </div>
  );
}
