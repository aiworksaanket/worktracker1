"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { deleteCampaign } from "@/app/(protected)/campaigns/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";

/**
 * Admin-only delete control for a single campaign row on the Campaign Builder page.
 */
export function CampaignRowActions({
  id,
  name,
}: {
  id: string;
  name: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteCampaign(id);
      if (!result.ok) {
        setConfirmOpen(false);
        setError(result.error);
        return;
      }
      setConfirmOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button
        variant="destructive"
        onClick={() => {
          setError(null);
          setConfirmOpen(true);
        }}
        disabled={isPending}
      >
        Delete
      </Button>

      {error && (
        <p className="basis-full text-right text-xs text-destructive">{error}</p>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete campaign"
        message={`Delete "${name}"? This permanently removes the campaign, its structures, tracker items, and history.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
