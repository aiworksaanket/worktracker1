"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  setPacingViewLabel,
  setPacingViewShowPacing,
} from "@/app/(protected)/settings/actions";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { PacingViewVisibilityRow } from "@/lib/pacing/visibility-types";

type Props = {
  views: PacingViewVisibilityRow[];
};

/** Campaign Pacing settings — display names + Show Pacing toggles. */
export function CampaignPacingSettings({ views: initialViews }: Props) {
  const [views, setViews] = useState(initialViews);
  const [labels, setLabels] = useState<Record<string, string>>(() =>
    Object.fromEntries(initialViews.map((v) => [v.id, v.label]))
  );
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [savingLabelId, setSavingLabelId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    setViews(initialViews);
    setLabels(Object.fromEntries(initialViews.map((v) => [v.id, v.label])));
  }, [initialViews]);

  function toggle(view: PacingViewVisibilityRow) {
    const next = !view.show_pacing;
    setPendingId(view.id);
    startTransition(async () => {
      const result = await setPacingViewShowPacing(view.id, next);
      setPendingId(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setViews((prev) =>
        prev.map((v) =>
          v.id === view.id ? { ...v, show_pacing: next } : v
        )
      );
      toast.success(
        next
          ? `${view.label} pacing is now visible`
          : `${view.label} pacing is now hidden`
      );
    });
  }

  function saveLabel(view: PacingViewVisibilityRow) {
    const draft = labels[view.id]?.trim() ?? "";
    if (!draft || draft === view.label) return;

    setSavingLabelId(view.id);
    startTransition(async () => {
      const result = await setPacingViewLabel(view.id, draft);
      setSavingLabelId(null);
      if (!result.ok) {
        toast.error(result.error);
        setLabels((prev) => ({ ...prev, [view.id]: view.label }));
        return;
      }
      setViews((prev) =>
        prev.map((v) => (v.id === view.id ? { ...v, label: draft } : v))
      );
      toast.success(`Display name updated to "${draft}"`);
    });
  }

  if (views.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No pacing views are configured yet.
      </p>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-border bg-muted/40 px-4 py-3 text-xs font-semibold tracking-wide text-muted-foreground">
        <span>Pacing view</span>
        <span className="w-24 text-right">Show Pacing</span>
      </div>
      <ul className="divide-y divide-border">
        {views.map((view) => {
          const toggleBusy = isPending && pendingId === view.id;
          const labelBusy = isPending && savingLabelId === view.id;
          const draftLabel = labels[view.id] ?? view.label;
          const labelDirty = draftLabel.trim() !== view.label;

          return (
            <li
              key={view.id}
              className="grid grid-cols-[1fr_auto] items-start gap-4 px-4 py-3.5"
            >
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    value={draftLabel}
                    disabled={labelBusy}
                    aria-label={`Display name for ${view.label}`}
                    className="h-8 max-w-[280px] text-sm font-semibold"
                    onChange={(e) =>
                      setLabels((prev) => ({
                        ...prev,
                        [view.id]: e.target.value,
                      }))
                    }
                    onBlur={() => saveLabel(view)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        saveLabel(view);
                        (e.target as HTMLInputElement).blur();
                      }
                      if (e.key === "Escape") {
                        setLabels((prev) => ({
                          ...prev,
                          [view.id]: view.label,
                        }));
                        (e.target as HTMLInputElement).blur();
                      }
                    }}
                  />
                  {labelDirty ? (
                    <button
                      type="button"
                      disabled={labelBusy || !draftLabel.trim()}
                      onClick={() => saveLabel(view)}
                      className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                    >
                      {labelBusy ? "Saving…" : "Save"}
                    </button>
                  ) : null}
                </div>
                <p className="truncate text-xs text-muted-foreground">
                  Sync type: {view.campaign_type}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={view.show_pacing}
                aria-label={`Show pacing for ${view.label}`}
                disabled={toggleBusy}
                onClick={() => toggle(view)}
                className={cn(
                  "inline-flex h-8 w-24 items-center justify-center rounded-md text-xs font-bold tracking-wide transition-colors",
                  view.show_pacing
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                  toggleBusy && "opacity-60"
                )}
              >
                {toggleBusy ? "…" : view.show_pacing ? "ON" : "OFF"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** @deprecated Use CampaignPacingSettings */
export const DashboardPacingSettings = CampaignPacingSettings;
