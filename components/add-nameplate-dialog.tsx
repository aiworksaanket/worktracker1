"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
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
 * Single field: `name`. The value is trimmed before saving and duplicates are
 * rejected via the unique `nameplates.name` constraint. Reusable: owns its own
 * dialog state and refreshes the server-rendered list on success.
 */
export function AddNameplateDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const normalized = name.trim();
    if (!normalized) {
      setError("Enter a nameplate name.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: insertError } = await supabase
      .from("nameplates")
      .insert({ name: normalized });

    if (insertError) {
      // 23505 = unique_violation on nameplates.name.
      setError(
        insertError.code === "23505"
          ? "This nameplate already exists."
          : insertError.message,
      );
      setLoading(false);
      return;
    }

    setLoading(false);
    setName("");
    setOpen(false);
    router.refresh();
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
          <DialogDescription>Add a global nameplate.</DialogDescription>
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
          <Button type="submit" disabled={loading}>
            {loading ? "Adding..." : "Add"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
