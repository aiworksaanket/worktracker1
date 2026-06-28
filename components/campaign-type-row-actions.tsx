"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  deleteCampaignType,
  renameCampaignType,
  setCampaignTypeActive,
} from "@/app/(protected)/campaign-types/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

/**
 * Admin-only management controls for a single campaign type row:
 * rename (Edit), activate/deactivate, and delete.
 *
 * All mutations go through Server Actions that re-verify admin authorization.
 * This component is only rendered for admins; it is a UX layer, not the
 * security boundary.
 */
export function CampaignTypeRowActions({
  id,
  name,
  active,
}: {
  id: string;
  name: string;
  active: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(name);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  function handleRename(e: React.FormEvent) {
    e.preventDefault();
    setRenameError(null);
    const trimmed = renameValue.trim().toUpperCase();
    if (!trimmed) return setRenameError("Campaign type name is required.");

    startTransition(async () => {
      const result = await renameCampaignType(id, trimmed);
      if (!result.ok) {
        setRenameError(result.error);
        return;
      }
      setRenameOpen(false);
      router.refresh();
    });
  }

  function handleToggleActive() {
    setRowError(null);
    startTransition(async () => {
      const result = await setCampaignTypeActive(id, !active);
      if (!result.ok) {
        setRowError(result.error);
        return;
      }
      router.refresh();
    });
  }

  function handleDelete() {
    setRowError(null);
    startTransition(async () => {
      const result = await deleteCampaignType(id);
      setConfirmDeleteOpen(false);
      if (!result.ok) {
        setRowError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setRenameValue(name);
            setRenameError(null);
            setRenameOpen(true);
          }}
          disabled={isPending}
        >
          Edit
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleToggleActive}
          disabled={isPending}
        >
          {active ? "Deactivate" : "Reactivate"}
        </Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => {
            setRowError(null);
            setConfirmDeleteOpen(true);
          }}
          disabled={isPending}
        >
          Delete
        </Button>
      </div>

      {rowError && <p className="text-xs text-destructive">{rowError}</p>}

      {/* Rename (Edit) dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename Campaign Type</DialogTitle>
            <DialogDescription>
              Existing campaigns using this type are updated automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRename} className="flex flex-col gap-4">
            <Input
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="uppercase"
            />
            {renameError && (
              <p className="text-sm text-destructive">{renameError}</p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRenameOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                {isPending ? "Saving…" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete campaign type"
        message={`Delete "${name}"? This removes its template (regions, sub-regions, and default languages). Campaigns already using it are not affected.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
