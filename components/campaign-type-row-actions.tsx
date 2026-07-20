"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import {
  renameCampaignType,
  setCampaignTypeActive,
  deleteCampaignType,
} from "@/app/(protected)/campaign-types/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { OverflowMenu } from "@/components/ui/overflow-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";

/**
 * Admin-only management controls for a single campaign type folder:
 * rename (Edit), activate/deactivate, and delete type.
 */
export function CampaignTypeRowActions({
  id,
  name,
  active,
  campaignCount = 0,
}: {
  id: string;
  name: string;
  active: boolean;
  campaignCount?: number;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(name);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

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
      toast.success("Campaign type renamed");
      router.refresh();
    });
  }

  function handleToggleActive() {
    setRowError(null);
    startTransition(async () => {
      const result = await setCampaignTypeActive(id, !active);
      if (!result.ok) {
        setRowError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success(active ? "Campaign type deactivated" : "Campaign type reactivated");
      router.refresh();
    });
  }

  function handleDeleteType() {
    setRowError(null);
    startTransition(async () => {
      const result = await deleteCampaignType(id);
      if (!result.ok) {
        setDeleteOpen(false);
        setRowError(result.error);
        toast.error("Couldn’t delete campaign type");
        return;
      }
      setDeleteOpen(false);
      toast.success("Campaign type deleted");
      router.refresh();
    });
  }

  const deleteMessage =
    campaignCount > 0
      ? `Delete "${name}"? This permanently removes the campaign type, its template, and all ${campaignCount} campaign${campaignCount !== 1 ? "s" : ""} under it (structures, tracker items, and history).`
      : `Delete "${name}"? This permanently removes the campaign type and its template.`;

  return (
    <div className="flex flex-col items-end gap-1">
      <OverflowMenu
        label={`Actions for ${name}`}
        items={[
          {
            label: "Edit",
            disabled: isPending,
            onSelect: () => {
              setRenameValue(name);
              setRenameError(null);
              setRenameOpen(true);
            },
          },
          {
            label: active ? "Deactivate" : "Reactivate",
            disabled: isPending,
            onSelect: handleToggleActive,
          },
          {
            label: "Delete Type",
            destructive: true,
            disabled: isPending,
            onSelect: () => {
              setRowError(null);
              setDeleteOpen(true);
            },
          },
        ]}
      />

      {rowError && <p className="text-xs text-destructive">{rowError}</p>}

      <ConfirmDialog
        open={deleteOpen}
        title="Delete campaign type"
        message={deleteMessage}
        confirmLabel="Delete Type"
        cancelLabel="Cancel"
        onConfirm={handleDeleteType}
        onCancel={() => setDeleteOpen(false)}
      />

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
    </div>
  );
}
