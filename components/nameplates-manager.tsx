"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  deleteNameplate,
  updateNameplate,
} from "@/app/(protected)/campaigns/actions";
import { AddNameplateDialog } from "@/components/add-nameplate-dialog";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
  formatRenameWarning,
  isNameplateInUse,
  type NameplateUsage,
} from "@/lib/nameplate-usage";
import type { Nameplate } from "@/types/database";

function displayName(np: Nameplate): string {
  return np.audience ? `${np.name} [${np.audience}]` : np.name;
}

const EMPTY_USAGE: NameplateUsage = {
  templateAssignments: 0,
  structureAssignments: 0,
  trackerItems: 0,
  campaigns: 0,
};

/**
 * Global nameplate dictionary — list, create, rename, and hard-delete nameplates.
 */
export function NameplatesManager({
  nameplates,
  isAdmin,
  usageById = {},
}: {
  nameplates: Nameplate[];
  isAdmin: boolean;
  usageById?: Record<string, NameplateUsage>;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<Nameplate | null>(null);
  const [editName, setEditName] = useState("");
  const [renameConfirmOpen, setRenameConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground max-w-xl">
            Global nameplate dictionary. Nameplates added here are available in
            every campaign type and tactic. Renaming updates the name everywhere
            the nameplate is used. Deleting removes it from all templates,
            structures, and tracker items.
          </p>
        </div>
        {isAdmin && <AddNameplateDialog />}
      </div>

      {error && (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {nameplates.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
          No nameplates yet.
          {isAdmin && " Use Add Nameplate to create one."}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {nameplates.map((np) => (
            <Card key={np.id} className="overflow-hidden">
              <CardContent className="flex items-start justify-between gap-3 py-3">
                <span
                  className="min-w-0 flex-1 break-words text-sm font-medium leading-snug"
                  title={displayName(np)}
                >
                  {displayName(np)}
                </span>
                {isAdmin && (
                  <div className="flex shrink-0 gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isPending && pendingId === np.id}
                      onClick={() => openEdit(np)}
                    >
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      disabled={isPending && pendingId === np.id}
                      onClick={() => {
                        setError(null);
                        setConfirmDeleteId(np.id);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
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
                ? `Change the name for "${displayName(editTarget)}".`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {renameConfirmOpen && editTarget ? (
            <>
              <p className="text-sm text-muted-foreground">
                {formatRenameWarning(
                  displayName(editTarget),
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
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={closeEdit}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={saveRename}
                >
                  {isPending ? "Saving..." : "Save"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete nameplate"
        message={
          deleteTarget
            ? `Delete "${displayName(deleteTarget)}"? This removes it from every campaign template, structure, and tracker item.`
            : ""
        }
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={() => confirmDeleteId && handleDelete(confirmDeleteId)}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}
