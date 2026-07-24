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
import { useNavigateWithProgress } from "@/components/navigation-pending";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { HistoryModal } from "@/components/history-modal";
import { CampaignStatusSelector } from "@/components/campaign-status-selector";
import { isCampaignTrackerReadOnly } from "@/lib/campaign-visibility";
import type { CampaignStatus, Role } from "@/types/database";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** One language item with its tracker row id and current local status. */
export type TrackerGroupLanguage = {
  code: string;
  itemId: string;
  currentStatus: "pending" | "live";
};

/** A nameplate with the language items grouped under it. */
export type TrackerGroup = {
  nameplate_id: string;
  nameplate_name: string;
  languages: TrackerGroupLanguage[];
};

/** Internal flat representation — TrackerGroupLanguage extended with nameplate info. */
type FlatItem = TrackerGroupLanguage & {
  nameplate_id: string;
  nameplate_name: string;
  /** Local status after overrides are applied. */
  status: "pending" | "live";
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Groups a flat item list into TrackerGroup[], sorted languages a-z. */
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
// Sub-components
// ---------------------------------------------------------------------------

/** Draggable wrapper around a LanguageChip. */
function DraggableChip({ itemId, code, currentStatus }: TrackerGroupLanguage) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: itemId,
    data: { currentStatus },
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

/** Nameplate card rendering draggable chips for each language. */
function TrackerBoardNameplateCard({ group }: { group: TrackerGroup }) {
  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col gap-2">
      <p className="text-sm font-semibold">{group.nameplate_name}</p>
      {group.languages.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {group.languages.map((lang) => (
            <DraggableChip key={lang.itemId} {...lang} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No languages assigned.</p>
      )}
    </div>
  );
}

/** Droppable column (Pending or Live). Highlights on hover. */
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
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <TrackerBoardNameplateCard key={g.nameplate_id} group={g} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Read-only sub-components (locked / archived campaigns)
// ---------------------------------------------------------------------------

/** Nameplate card with plain (non-draggable) language chips. */
function ReadOnlyNameplateCard({ group }: { group: TrackerGroup }) {
  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col gap-2">
      <p className="text-sm font-semibold">{group.nameplate_name}</p>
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
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <ReadOnlyNameplateCard key={g.nameplate_id} group={g} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Client component that owns the DnD context, batch-save logic, history
 * modal, navigation guard, and campaign status selector.
 *
 * Props:
 *  - userRole       controls admin-only UI (status selector)
 *  - campaignStatus active → full DnD; locked/archived → read-only
 *
 * Batch save rules:
 *  - Drags update local state only (statusOverrides map).
 *  - DB write happens only when user clicks "Update".
 *  - Partial save: successful items removed from dirty set; failed kept dirty.
 *  - Progress bar updates only after router.refresh().
 *
 * updated_at is managed by a Postgres trigger.
 * History is written by a Postgres trigger on every successful UPDATE.
 */
export function TrackerBoard({
  pendingGroups,
  liveGroups,
  campaignId,
  userRole,
  campaignStatus,
  backHref = "/",
}: {
  pendingGroups: TrackerGroup[];
  liveGroups: TrackerGroup[];
  campaignId: string;
  userRole: Role;
  campaignStatus: CampaignStatus;
  backHref?: string;
}) {
  const router = useRouter();
  const navigateWithProgress = useNavigateWithProgress();

  const isReadOnly = isCampaignTrackerReadOnly(campaignStatus);

  // itemId → new status for every drag that differs from the server state.
  const [statusOverrides, setStatusOverrides] = useState<
    Map<string, "pending" | "live">
  >(new Map());
  const [activeChip, setActiveChip] = useState<{ code: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmNav, setConfirmNav] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const isDirty = statusOverrides.size > 0;

  // Stable map of server-side status for each item.
  const originalStatus = useMemo(() => {
    const map = new Map<string, "pending" | "live">();
    for (const g of pendingGroups)
      for (const l of g.languages) map.set(l.itemId, "pending");
    for (const g of liveGroups)
      for (const l of g.languages) map.set(l.itemId, "live");
    return map;
  }, [pendingGroups, liveGroups]);

  // Flatten + apply local overrides → derive display columns.
  const allFlatItems = useMemo<FlatItem[]>(() => {
    const fromPending: FlatItem[] = pendingGroups.flatMap((g) =>
      g.languages.map((l) => ({
        ...l,
        nameplate_id: g.nameplate_id,
        nameplate_name: g.nameplate_name,
        status: statusOverrides.get(l.itemId) ?? "pending",
      }))
    );
    const fromLive: FlatItem[] = liveGroups.flatMap((g) =>
      g.languages.map((l) => ({
        ...l,
        nameplate_id: g.nameplate_id,
        nameplate_name: g.nameplate_name,
        status: statusOverrides.get(l.itemId) ?? "live",
      }))
    );
    return [...fromPending, ...fromLive];
  }, [pendingGroups, liveGroups, statusOverrides]);

  const displayPendingGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "pending")),
    [allFlatItems]
  );
  const displayLiveGroups = useMemo(
    () => groupByNameplate(allFlatItems.filter((i) => i.status === "live")),
    [allFlatItems]
  );

  // Browser-level warning for page refresh / tab close.
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isDirty]);

  function handleBackClick() {
    if (isDirty) {
      setConfirmNav(true);
    } else {
      navigateWithProgress(backHref);
    }
  }

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const item = allFlatItems.find((i) => i.itemId === event.active.id);
      if (item) setActiveChip({ code: item.code });
    },
    [allFlatItems]
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      setActiveChip(null);
      if (!over) return;

      const itemId = active.id as string;
      const currentStatus = active.data.current?.currentStatus as
        | "pending"
        | "live"
        | undefined;
      const targetStatus = over.id as "pending" | "live";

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
    },
    [originalStatus]
  );

  // Batch save — partial save: remove successful items, keep failed ones dirty.
  const handleSave = useCallback(async () => {
    if (statusOverrides.size === 0) return;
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

    // Remove only the successfully saved items from the dirty set.
    if (succeeded.length > 0) {
      setStatusOverrides((prev) => {
        const next = new Map(prev);
        for (const s of succeeded) next.delete(s.id);
        return next;
      });
    }

    if (failed.length > 0) {
      setSaveError(
        `${failed.length} item${failed.length !== 1 ? "s" : ""} failed to save. Please try again.`
      );
    }

    setIsSaving(false);

    // Refresh server state if anything was saved (even partial).
    if (succeeded.length > 0) {
      router.refresh();
    }
  }, [statusOverrides, router]);

  return (
    <div className="flex flex-col gap-4">
      {/* Nav row: ← Home | History | (admin) Status selector */}
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={handleBackClick}>
          ← Back
        </Button>
        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Read-only banner */}
      {isReadOnly && (
        <div className="rounded-lg border bg-muted px-4 py-2">
          <p className="text-sm text-muted-foreground">
            This campaign is <span className="font-medium">Archived</span>. The
            tracker is read-only.
          </p>
        </div>
      )}

      {/* Unsaved-changes banner (only when active + dirty) */}
      {!isReadOnly && isDirty && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 dark:border-amber-800 dark:bg-amber-950/30">
          <span className="text-sm text-amber-700 dark:text-amber-400">
            {statusOverrides.size} unsaved change
            {statusOverrides.size !== 1 ? "s" : ""}
          </span>
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving…" : "Update"}
          </Button>
        </div>
      )}

      {saveError && (
        <p className="text-sm text-destructive">{saveError}</p>
      )}

      {/* Columns: DnD (active) or read-only (locked/archived) */}
      {isReadOnly ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <ReadOnlyColumn
            label="Pending"
            groups={pendingGroups}
            emptyMessage="No pending items."
          />
          <ReadOnlyColumn
            label="Live"
            groups={liveGroups}
            emptyMessage="Nothing live yet."
          />
        </div>
      ) : (
        <DndContext onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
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
            {activeChip ? (
              <span className="cursor-grabbing">
                <LanguageChip code={activeChip.code} />
              </span>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      {/* Navigation guard dialog */}
      <ConfirmDialog
        open={confirmNav}
        message="You have unsaved changes. If you leave now, your changes will be lost."
        onConfirm={() =>
          navigateWithProgress(backHref, { bypassGuard: true })
        }
        onCancel={() => setConfirmNav(false)}
      />

      {/* History modal */}
      <HistoryModal
        campaignId={campaignId}
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
      />
    </div>
  );
}
