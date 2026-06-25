"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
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
 * On success, navigates to the Campaign Type Builder for the new type.
 */
export function CreateCampaignTypeForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmed = name.trim().toUpperCase();
    if (!trimmed) return setError("Campaign type name is required.");

    setLoading(true);
    const supabase = createClient();
    const { data, error: insertError } = await supabase
      .from("campaign_types")
      .insert({ name: trimmed })
      .select()
      .single();

    if (insertError) {
      setError(
        insertError.code === "23505"
          ? `"${trimmed}" already exists.`
          : insertError.message
      );
      setLoading(false);
      return;
    }

    setOpen(false);
    setName("");
    router.push(`/campaign-types/${data.id}`);
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button">Create Campaign Type</Button>}
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Campaign Type</DialogTitle>
          <DialogDescription>
            Add a new campaign type (e.g., ITTT, Newcomer, MAF). You will be
            taken to the template builder after creation.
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
          <Button type="submit" disabled={loading}>
            {loading ? "Creating…" : "Create & Open Builder"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
