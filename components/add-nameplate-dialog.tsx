"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { quickCreateNameplate } from "@/app/(protected)/campaigns/actions";
import { GroupMembershipChecklist } from "@/components/group-membership-checklist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { NameplateGroupView } from "@/lib/nameplate-groups";

/**
 * Add a global nameplate. Optionally assign it to one or more groups in the
 * same step — still one nameplate row, memberships stored separately.
 */
export function AddNameplateDialog({
  groups,
}: {
  groups: NameplateGroupView[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(
    () => new Set()
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function reset() {
    setName("");
    setSelectedGroupIds(new Set());
    setError(null);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const normalized = name.trim();
    if (!normalized) {
      setError("Enter a nameplate name.");
      return;
    }

    startTransition(async () => {
      const result = await quickCreateNameplate({
        name: normalized,
        category: null,
        audience: null,
        groupIds: Array.from(selectedGroupIds),
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      reset();
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm">
            Add Nameplate
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Nameplate</DialogTitle>
          <DialogDescription>
            Creates one nameplate. Assigning groups is optional — skip to leave
            it Unassigned.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="nameplate-name">Name</Label>
            <Input
              id="nameplate-name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">Assign to Group</span>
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
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Adding..." : "Create Nameplate"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
