"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { createCampaignType } from "@/app/(protected)/campaign-types/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";

/**
 * "Create Campaign Type" button + dialog (admin only).
 *
 * Submits through the `createCampaignType` Server Action, which re-verifies
 * admin authorization on the server. On success, navigates to the Campaign
 * Type Builder for the new type.
 */
export function CreateCampaignTypeForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim().toUpperCase();
    if (!trimmed) return setError("Campaign type name is required.");

    startTransition(async () => {
      const result = await createCampaignType(trimmed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      setName("");
      // Stay on Campaign Builder and refresh so the new type folder appears.
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm">
            Create Campaign Type
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Campaign Type</DialogTitle>
          <DialogDescription>
            Add a new campaign type (e.g., ITTT, Newcomer, MAF). Once created,
            create a campaign of this type to configure its template.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Input
            autoFocus
            placeholder="ITTT"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="uppercase"
          />
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Creating…" : "Create & Open Builder"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
