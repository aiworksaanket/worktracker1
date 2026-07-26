"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { createClient } from "@/lib/supabase/client";
import { toUserFacingDbError } from "@/lib/errors/map-db-error";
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
 * Add a global language (Client Component).
 *
 * Single field: `code`. The value is trimmed and uppercased before saving
 * (e.g. "hin" -> "HIN"), so duplicates are detected consistently against the
 * unique `languages.code` constraint. Reusable: owns its own dialog state and
 * refreshes the server-rendered list on success.
 */
export function AddLanguageDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const normalized = code.trim().toUpperCase();
    if (!normalized) {
      setError("Enter a language code.");
      return;
    }

    setLoading(true);
    const supabase = createClient();
    const { error: insertError } = await supabase
      .from("languages")
      .insert({ code: normalized });

    if (insertError) {
      // 23505 = unique_violation on languages.code.
      setError(
        insertError.code === "23505"
          ? "This language already exists."
          : toUserFacingDbError(insertError, "Failed to add language."),
      );
      setLoading(false);
      return;
    }

    setLoading(false);
    setCode("");
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button type="button" variant="outline" size="sm">
            Add Language
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Language</DialogTitle>
          <DialogDescription>
            Codes are saved in uppercase (e.g. hin → HIN).
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="language-code">Code</Label>
            <Input
              id="language-code"
              required
              autoFocus
              placeholder="HIN"
              value={code}
              onChange={(e) => setCode(e.target.value)}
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
