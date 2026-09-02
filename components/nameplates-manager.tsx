"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";

import {
  addNameplatesToGroup,
  createNameplateGroup,
  deleteNameplateGroup,
  removeNameplateFromGroup,
  renameNameplateGroup,
  setNameplateGroupMemberships,
} from "@/app/(protected)/campaign-builder/nameplates/actions";
import {
  deleteNameplate,
  updateNameplate,
} from "@/app/(protected)/campaigns/actions";
import { AddNameplateDialog } from "@/components/add-nameplate-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { GroupMembershipChecklist } from "@/components/group-membership-checklist";
import { Button } from "@/components/ui/button";
import { OverflowMenu } from "@/components/ui/overflow-menu";
import { ChevronDown, ChevronRight } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  displayNameplateName,
  partitionNameplatesByGroup,
  type NameplateGroupView,
} from "@/lib/nameplate-groups";
import {
  formatRenameWarning,
  isNameplateInUse,
  type NameplateUsage,
} from "@/lib/nameplate-usage";
import type { Nameplate } from "@/types/database";

const EMPTY_USAGE: NameplateUsage = {
  templateAssignments: 0,
  structureAssignments: 0,
  trackerItems: 0,
  campaigns: 0,
};

const UNASSIGNED_KEY = "__unassigned__";

/**
 * Global nameplate dictionary organized by Nameplate Groups.
 * Groups are a filter/org layer — deleting a group never deletes nameplates.
 */
export function NameplatesManager({
  nameplates,
  groups,
  isAdmin,
  usageById = {},
  typeNamesByGroupId = {},
}: {
  nameplates: Nameplate[];
  groups: NameplateGroupView[];
  isAdmin: boolean;
  usageById?: Record<string, NameplateUsage>;
  typeNamesByGroupId?: Record<string, string[]>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Nameplate | null>(null);
  const [editName, setEditName] = useState("");
  const [renameConfirmOpen, setRenameConfirmOpen] = useState(false);

  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [renameGroup, setRenameGroup] = useState<NameplateGroupView | null>(null);
  const [renameGroupName, setRenameGroupName] = useState("");
  const [deleteGroup, setDeleteGroup] = useState<NameplateGroupView | null>(null);

  const [addToGroup, setAddToGroup] = useState<NameplateGroupView | null>(null);
  const [addSelection, setAddSelection] = useState<Set<string>>(() => new Set());

  const [assignTarget, setAssignTarget] = useState<Nameplate | null>(null);
  const [assignGroupIds, setAssignGroupIds] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());

  const partitioned = useMemo(
    () => partitionNameplatesByGroup(nameplates, groups),
    [nameplates, groups]
  );

  const deleteTarget = nameplates.find((n) => n.id === confirmDeleteId);
  const editUsage = editTarget
    ? (usageById[editTarget.id] ?? EMPTY_USAGE)
    : EMPTY_USAGE;

  function openEdit(np: Nameplate) {
    setError(null);
    setRenameConfirmOpen(false);
    setEditTarget(np);
    setEditName(np.name);
  }

  function closeEdit() {
    setEditTarget(null);
    setEditName("");
    setRenameConfirmOpen(false);
  }

  function handleDelete(id: string) {
    setError(null);
    setPendingId(id);
    startTransition(async () => {
      const result = await deleteNameplate(id);
      setPendingId(null);
      setConfirmDeleteId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function saveRename() {
    if (!editTarget) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      setError("Enter a nameplate name.");
      return;
    }
    if (trimmed === editTarget.name) {
      closeEdit();
      return;
    }
    if (isNameplateInUse(editUsage)) {
      setRenameConfirmOpen(true);
      return;
    }
    performRename(trimmed);
  }

  function performRename(name: string) {
    if (!editTarget) return;
    setError(null);
    setPendingId(editTarget.id);
    startTransition(async () => {
      const result = await updateNameplate(editTarget.id, { name });
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        setRenameConfirmOpen(false);
        return;
      }
      closeEdit();
      router.refresh();
    });
  }

  function handleCreateGroup() {
    const trimmed = newGroupName.trim();
    if (!trimmed) {
      setError("Enter a group name.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await createNameplateGroup(trimmed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNewGroupName("");
      setCreateGroupOpen(false);
      router.refresh();
    });
  }

  function handleRenameGroup() {
    if (!renameGroup) return;
    const trimmed = renameGroupName.trim();
    if (!trimmed) {
      setError("Enter a group name.");
      return;
    }
    setError(null);
    setPendingId(renameGroup.id);
    startTransition(async () => {
      const result = await renameNameplateGroup(renameGroup.id, trimmed);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setRenameGroup(null);
      router.refresh();
    });
  }

  function handleDeleteGroup() {
    if (!deleteGroup) return;
    setError(null);
    setPendingId(deleteGroup.id);
    startTransition(async () => {
      const result = await deleteNameplateGroup(deleteGroup.id);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDeleteGroup(null);
      router.refresh();
    });
  }

  function handleRemoveFromGroup(groupId: string, nameplateId: string) {
    setError(null);
    setPendingId(`${groupId}:${nameplateId}`);
    startTransition(async () => {
      const result = await removeNameplateFromGroup(groupId, nameplateId);
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleAddToGroup() {
    if (!addToGroup || addSelection.size === 0) {
      setAddToGroup(null);
      return;
    }
    setError(null);
    setPendingId(addToGroup.id);
    startTransition(async () => {
      const result = await addNameplatesToGroup(
        addToGroup.id,
        Array.from(addSelection)
      );
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAddToGroup(null);
      setAddSelection(new Set());
      router.refresh();
    });
  }

  function openAssign(np: Nameplate) {
    const current = new Set(
      groups.filter((g) => g.nameplateIds.includes(np.id)).map((g) => g.id)
    );
    setAssignTarget(np);
    setAssignGroupIds(current);
    setError(null);
  }

  function handleAssignSave() {
    if (!assignTarget) return;
    setError(null);
    setPendingId(assignTarget.id);
    startTransition(async () => {
      const result = await setNameplateGroupMemberships(
        assignTarget.id,
        Array.from(assignGroupIds)
      );
      setPendingId(null);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setAssignTarget(null);
      router.refresh();
    });
  }

  function toggleExpanded(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const addCandidates = addToGroup
    ? nameplates.filter(
        (n) => n.active && !addToGroup.nameplateIds.includes(n.id)
      )
    : [];

  return (
    <div className="flex flex-col gap-6">
      {isAdmin && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setError(null);
              setNewGroupName("");
              setCreateGroupOpen(true);
            }}
          >
            Create Group
          </Button>
          <AddNameplateDialog groups={groups} />
        </div>
      )}

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {nameplates.length === 0 && groups.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No nameplates yet.
          {isAdmin && " Create a group or add a nameplate to get started."}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {partitioned.grouped.map(({ group, nameplates: members }) => (
            <NameplateGroupSection
              key={group.id}
              title={group.name}
              count={members.length}
              expanded={expandedIds.has(group.id)}
              onToggle={() => toggleExpanded(group.id)}
              isAdmin={isAdmin}
              actions={
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setError(null);
                      setAddSelection(new Set());
                      setAddToGroup(group);
                    }}
                  >
                    Add Nameplates
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setError(null);
                      setRenameGroup(group);
                      setRenameGroupName(group.name);
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setError(null);
                      setDeleteGroup(group);
                    }}
                  >
                    Delete group
                  </Button>
                </>
              }
            >
              {members.length === 0 ? (
                <p className="px-4 py-3 text-sm text-muted-foreground">
                  No nameplates assigned.
                </p>
              ) : (
                members.map((np) => (
                  <NameplateRow
                    key={`${group.id}-${np.id}`}
                    np={np}
                    isAdmin={isAdmin}
                    busy={isPending && pendingId === np.id}
                    onEdit={() => openEdit(np)}
                    onDelete={() => {
                      setError(null);
                      setConfirmDeleteId(np.id);
                    }}
                    onAssign={() => openAssign(np)}
                    onRemoveFromGroup={() =>
                      handleRemoveFromGroup(group.id, np.id)
                    }
                    removeBusy={
                      isPending && pendingId === `${group.id}:${np.id}`
                    }
                  />
                ))
              )}
            </NameplateGroupSection>
          ))}

          <NameplateGroupSection
            title="Unassigned"
            count={partitioned.unassigned.length}
            expanded={expandedIds.has(UNASSIGNED_KEY)}
            onToggle={() => toggleExpanded(UNASSIGNED_KEY)}
            isAdmin={false}
            description="Nameplates with no group yet. Assigning a group does not duplicate the nameplate."
          >
            {partitioned.unassigned.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                All nameplates are in a group.
              </p>
            ) : (
              partitioned.unassigned.map((np) => (
                <NameplateRow
                  key={np.id}
                  np={np}
                  isAdmin={isAdmin}
                  busy={isPending && pendingId === np.id}
                  onEdit={() => openEdit(np)}
                  onDelete={() => {
                    setError(null);
                    setConfirmDeleteId(np.id);
                  }}
                  onAssign={() => openAssign(np)}
                />
              ))
            )}
          </NameplateGroupSection>
        </div>
      )}

      <Dialog
        open={editTarget !== null}
        onOpenChange={(open) => {
          if (!open) closeEdit();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Edit nameplate</DialogTitle>
            <DialogDescription>
              {editTarget
                ? `Change the name for "${displayNameplateName(editTarget)}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {renameConfirmOpen && editTarget ? (
            <>
              <p className="text-sm text-muted-foreground">
                {formatRenameWarning(
                  displayNameplateName(editTarget),
                  editName.trim(),
                  editUsage
                )}
              </p>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => setRenameConfirmOpen(false)}
                >
                  Back
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={() => performRename(editName.trim())}
                >
                  {isPending ? "Saving..." : "Save rename"}
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="edit-nameplate-name">Name</Label>
                <Input
                  id="edit-nameplate-name"
                  required
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      saveRename();
                    }
                  }}
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={closeEdit}>
                  Cancel
                </Button>
                <Button type="button" size="sm" disabled={isPending} onClick={saveRename}>
                  {isPending ? "Saving..." : "Save"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={createGroupOpen} onOpenChange={setCreateGroupOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Nameplate Group</DialogTitle>
            <DialogDescription>
              Groups organize which nameplates Campaign Builder shows for a
              campaign type. They are not part of Tracker.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="new-group-name">Group name</Label>
            <Input
              id="new-group-name"
              autoFocus
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCreateGroup();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setCreateGroupOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={isPending} onClick={handleCreateGroup}>
              {isPending ? "Creating…" : "Create Group"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={renameGroup !== null}
        onOpenChange={(open) => {
          if (!open) setRenameGroup(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Rename group</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="rename-group-name">Group name</Label>
            <Input
              id="rename-group-name"
              autoFocus
              value={renameGroupName}
              onChange={(e) => setRenameGroupName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRenameGroup(null)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={isPending} onClick={handleRenameGroup}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addToGroup !== null}
        onOpenChange={(open) => {
          if (!open) setAddToGroup(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Add nameplates{addToGroup ? ` to ${addToGroup.name}` : ""}
            </DialogTitle>
            <DialogDescription>
              This only creates a group membership. It does not duplicate
              nameplates.
            </DialogDescription>
          </DialogHeader>
          {addCandidates.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Every nameplate is already in this group.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto">
              <GroupMembershipChecklist
                groups={addCandidates.map((n) => ({
                  id: n.id,
                  name: displayNameplateName(n),
                  sortOrder: 0,
                  nameplateIds: [],
                }))}
                selectedIds={addSelection}
                disabled={isPending}
                onToggle={(id, checked) => {
                  setAddSelection((prev) => {
                    const next = new Set(prev);
                    if (checked) next.add(id);
                    else next.delete(id);
                    return next;
                  });
                }}
              />
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAddToGroup(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={isPending || addSelection.size === 0}
              onClick={handleAddToGroup}
            >
              {isPending ? "Adding…" : "Add Selected"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={assignTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Assign groups
              {assignTarget ? ` — ${displayNameplateName(assignTarget)}` : ""}
            </DialogTitle>
            <DialogDescription>
              One nameplate record. Memberships can span multiple groups.
            </DialogDescription>
          </DialogHeader>
          <GroupMembershipChecklist
            groups={groups}
            selectedIds={assignGroupIds}
            disabled={isPending}
            onToggle={(id, checked) => {
              setAssignGroupIds((prev) => {
                const next = new Set(prev);
                if (checked) next.add(id);
                else next.delete(id);
                return next;
              });
            }}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setAssignTarget(null)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" disabled={isPending} onClick={handleAssignSave}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete nameplate"
        message={
          deleteTarget
            ? `Delete "${displayNameplateName(deleteTarget)}"? This removes it from every campaign template, structure, and tracker item.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />

      <ConfirmDialog
        open={deleteGroup !== null}
        title="Delete group"
        message={
          deleteGroup
            ? deleteGroupMessage(deleteGroup, typeNamesByGroupId)
            : ""
        }
        confirmLabel="Delete group"
        cancelLabel="Cancel"
        onConfirm={handleDeleteGroup}
        onCancel={() => setDeleteGroup(null)}
      />
    </div>
  );
}

function deleteGroupMessage(
  group: NameplateGroupView,
  typeNamesByGroupId: Record<string, string[]>
): string {
  const types = typeNamesByGroupId[group.id] ?? [];
  const typeNote =
    types.length > 0
      ? ` This group is used by ${types.join(", ")}. Deleting it only changes future Campaign Builder selection.`
      : "";
  return `Delete group "${group.name}"? Nameplates stay in the library.${typeNote} Existing campaigns are not changed.`;
}

function NameplateGroupSection({
  title,
  count,
  expanded,
  onToggle,
  isAdmin,
  actions,
  description,
  children,
}: {
  title: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  isAdmin: boolean;
  actions?: ReactNode;
  description?: string;
  children: ReactNode;
}) {
  const countLabel = `${count} Nameplate${count === 1 ? "" : "s"}`;
  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-start justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={onToggle}
          className="min-w-0 flex-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          aria-expanded={expanded}
        >
          <h2 className="truncate text-sm font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
          <span className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <Chevron className="size-3.5 shrink-0" aria-hidden="true" />
            {countLabel}
          </span>
        </button>
        {isAdmin && actions ? (
          <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
            {actions}
          </div>
        ) : null}
      </div>
      {expanded ? (
        <div className="border-t border-border">{children}</div>
      ) : null}
    </section>
  );
}

function NameplateRow({
  np,
  isAdmin,
  busy,
  onEdit,
  onDelete,
  onAssign,
  onRemoveFromGroup,
  removeBusy,
}: {
  np: Nameplate;
  isAdmin: boolean;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onAssign: () => void;
  onRemoveFromGroup?: () => void;
  removeBusy?: boolean;
}) {
  const label = displayNameplateName(np);
  const menuItems = [
    { label: "Assign", onSelect: onAssign, disabled: busy },
    ...(onRemoveFromGroup
      ? [
          {
            label: "Remove",
            onSelect: onRemoveFromGroup,
            disabled: Boolean(removeBusy || busy),
          },
        ]
      : []),
    { label: "Edit", onSelect: onEdit, disabled: busy },
    { label: "Delete", onSelect: onDelete, disabled: busy, destructive: true },
  ];

  return (
    <div className="flex min-w-0 items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-b-0">
      <p
        className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground [overflow-wrap:break-word]"
        title={label}
      >
        {label}
      </p>
      {isAdmin ? (
        <>
          <div className="hidden shrink-0 items-center gap-1.5 md:flex">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onAssign}
            >
              Assign
            </Button>
            {onRemoveFromGroup ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={removeBusy || busy}
                onClick={onRemoveFromGroup}
              >
                Remove
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={onEdit}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy}
              onClick={onDelete}
            >
              Delete
            </Button>
          </div>
          <div className="shrink-0 md:hidden">
            <OverflowMenu label={`Actions for ${label}`} items={menuItems} />
          </div>
        </>
      ) : null}
    </div>
  );
}
