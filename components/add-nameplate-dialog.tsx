"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { quickCreateNameplate } from "@/app/(protected)/campaigns/actions";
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

/**
 * Add a global nameplate (Client Component).
 *
 * Uses the shared server action so the nameplate is saved to the global library
 * and all Campaign Builder pages refresh their available nameplate lists.
 */
export function AddNameplateDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      setName("");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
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
            Add a global nameplate. It will be available in every campaign type and tactic.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="nameplate-name">Name</Label>
            <Input
              id="nameplate-name"
              required
              autoFocus
              placeholder="Pixel 9 Pro"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {error ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" disabled={isPending}>
            {isPending ? "Adding..." : "Add"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
