"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { TrackerSaveSummary } from "@/lib/tracker-save-summary";

type Props = {
  open: boolean;
  summary: TrackerSaveSummary;
  isSaving: boolean;
  saveError: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * Hierarchical review of pending Tracker status changes before a batch save.
 */
export function TrackerSaveConfirmDialog({
  open,
  summary,
  isSaving,
  saveError,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !isSaving) onCancel();
      }}
    >
      <DialogContent className="flex max-h-[min(85vh,720px)] flex-col gap-0 overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0 pb-3">
          <DialogTitle>Changes Ready to Save</DialogTitle>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {summary.transitions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No changes to save.</p>
          ) : (
            <div className="flex flex-col gap-5">
              {summary.transitions.map((transition) => (
                <section key={transition.label} className="flex flex-col gap-3">
                  <h3 className="text-sm font-semibold text-foreground">
                    {transition.label}
                  </h3>
                  {transition.regions.map((region, regionIndex) => (
                    <div
                      key={`${transition.label}-${region.region}`}
                      className={
                        regionIndex > 0
                          ? "border-t border-border pt-3"
                          : undefined
                      }
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {region.region}
                      </p>
                      <div className="mt-2 flex flex-col gap-3 pl-1">
                        {region.tactics.map((tactic) => (
                          <div key={`${region.region}-${tactic.tacticName}`}>
                            <p className="text-xs font-semibold tracking-wide text-muted-foreground">
                              {tactic.tacticName}
                            </p>
                            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-foreground">
                              {tactic.items.map((item) => (
                                <li key={`${tactic.tacticName}-${item.id}`}>
                                  {item.label}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </section>
              ))}

              <section className="border-t border-border pt-3">
                <h3 className="text-sm font-semibold text-foreground">
                  Summary
                </h3>
                <dl className="mt-2 space-y-1 text-sm">
                  {summary.transitions.map((transition) => (
                    <div
                      key={`summary-${transition.label}`}
                      className="flex justify-between gap-4"
                    >
                      <dt className="text-muted-foreground">
                        {transition.label}
                      </dt>
                      <dd className="font-medium tabular-nums text-foreground">
                        {transition.count}
                      </dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4 border-t border-border pt-2 font-semibold">
                    <dt>Total Changes</dt>
                    <dd className="tabular-nums">{summary.total}</dd>
                  </div>
                </dl>
              </section>
            </div>
          )}
        </div>

        {saveError ? (
          <p className="shrink-0 pt-3 text-sm text-destructive" role="alert">
            {saveError}
          </p>
        ) : null}

        <DialogFooter className="shrink-0 pt-4">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={onConfirm}
            disabled={isSaving || summary.total === 0}
          >
            {isSaving ? "Saving…" : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
