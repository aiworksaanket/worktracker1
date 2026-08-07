"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setPacingViewShowPacing } from "@/app/(protected)/settings/actions";
import { cn } from "@/lib/utils";
import type { PacingViewVisibilityRow } from "@/lib/pacing/visibility-types";

type Props = {
  views: PacingViewVisibilityRow[];
};

/**
 * Dashboard Settings — Show Pacing toggles per pacing_views row.
 */
export function DashboardPacingSettings({ views: initialViews }: Props) {
  const [views, setViews] = useState(initialViews);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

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
        <span>Campaign Type</span>
        <span className="w-24 text-right">Show Pacing</span>
      </div>
      <ul className="divide-y divide-border">
        {views.map((view) => {
          const busy = isPending && pendingId === view.id;
          return (
            <li
              key={view.id}
              className="grid grid-cols-[1fr_auto] items-center gap-4 px-4 py-3.5"
            >
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {view.label}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {view.campaign_type}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={view.show_pacing}
                aria-label={`Show pacing for ${view.label}`}
                disabled={busy}
                onClick={() => toggle(view)}
                className={cn(
                  "inline-flex h-8 w-24 items-center justify-center rounded-md text-xs font-bold tracking-wide transition-colors",
                  view.show_pacing
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                  busy && "opacity-60"
                )}
              >
                {busy ? "…" : view.show_pacing ? "ON" : "OFF"}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
