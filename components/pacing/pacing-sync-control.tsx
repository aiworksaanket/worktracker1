"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Calendar, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  getPacingSyncStatus,
  syncPacingView,
  type PacingLastSyncInfo,
  type PacingSyncStatus,
} from "@/app/(protected)/pacing/actions";
import { CAMPAIGN_TZ } from "@/lib/timeline";

type ChangeSummary = {
  campaignsUpdated: number;
  budgetsChanged: number;
  spentChanged: number;
  newCampaigns: number;
  removedCampaigns: number;
};

function changesHaveDiff(c: ChangeSummary): boolean {
  return (
    c.campaignsUpdated > 0 ||
    c.budgetsChanged > 0 ||
    c.spentChanged > 0 ||
    c.newCampaigns > 0 ||
    c.removedCampaigns > 0
  );
}

type Props = {
  viewSlug: string;
  /** Initial status from the server (avoids a flash). */
  initialStatus: PacingSyncStatus;
  /** Optional calendar "Data as of" label (business day). */
  dataAsOf?: string | null;
  className?: string;
  /** Called after a successful sync so parents can refresh local state. */
  onSynced?: () => void;
};

function formatLastSyncedAt(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: "—", time: "" };
  }
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: CAMPAIGN_TZ,
  }).format(d);
  const time = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: CAMPAIGN_TZ,
  }).format(d);
  return { date, time };
}

function formatDataAsOf(iso: string | null | undefined): string {
  if (!iso) return "Not synced yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not synced yet";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    weekday: "short",
    timeZone: CAMPAIGN_TZ,
  }).format(d);
}

function buildChangeLines(changes: ChangeSummary): string[] {
  const lines: string[] = [];
  if (changes.campaignsUpdated > 0) {
    lines.push(
      `${changes.campaignsUpdated} campaign${changes.campaignsUpdated === 1 ? "" : "s"} updated`
    );
  }
  if (changes.budgetsChanged > 0) {
    lines.push(
      `${changes.budgetsChanged} budget${changes.budgetsChanged === 1 ? "" : "s"} changed`
    );
  }
  if (changes.spentChanged > 0) {
    lines.push(
      `${changes.spentChanged} amount spent value${changes.spentChanged === 1 ? "" : "s"} changed`
    );
  }
  if (changes.newCampaigns > 0) {
    lines.push(
      `${changes.newCampaigns} new campaign${changes.newCampaigns === 1 ? "" : "s"} imported`
    );
  }
  if (changes.removedCampaigns > 0) {
    lines.push(
      `${changes.removedCampaigns} campaign${changes.removedCampaigns === 1 ? "" : "s"} removed`
    );
  }
  return lines;
}

/** Reusable pacing sync control — header actions + last-synced copy. */
export function PacingSyncControl({
  viewSlug,
  initialStatus,
  dataAsOf,
  className,
  onSynced,
}: Props) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [isPending, startTransition] = useTransition();

  const syncingLocally = isPending;
  const syncingRemotely = Boolean(status.inProgress) && !syncingLocally;
  const syncBlocked = syncingLocally || syncingRemotely;
  const canSync = status.configured && status.liveSyncEnabled;

  useEffect(() => {
    setStatus(initialStatus);
  }, [initialStatus]);

  // Poll while another user is syncing so the button re-enables when they finish.
  useEffect(() => {
    if (!status.inProgress || isPending) return;
    const id = window.setInterval(() => {
      void getPacingSyncStatus(viewSlug).then((next) => {
        const wasInProgress = Boolean(status.inProgress);
        setStatus(next);
        if (wasInProgress && !next.inProgress) {
          router.refresh();
          onSynced?.();
        }
      });
    }, 2500);
    return () => window.clearInterval(id);
  }, [status.inProgress, isPending, viewSlug, router, onSynced]);

  function handleSync() {
    if (!canSync || syncBlocked) return;
    startTransition(async () => {
      const result = await syncPacingView(viewSlug);
      const nextStatus = await getPacingSyncStatus(viewSlug);
      setStatus(nextStatus);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      const { date, time } = formatLastSyncedAt(result.finishedAt);
      const changeLines = changesHaveDiff(result.changes)
        ? buildChangeLines(result.changes)
        : ["No changes detected since the previous sync."];

      toast.success("Pacing synced successfully", {
        description: [`Updated: ${date} · ${time}`, ...changeLines].join("\n"),
      });

      router.refresh();
      onSynced?.();
    });
  }

  const last = status.lastSuccess;
  const buttonLabel = syncingLocally
    ? "Syncing…"
    : syncingRemotely
      ? status.inProgress?.triggeredByName
        ? `Sync in progress by ${status.inProgress.triggeredByName}…`
        : "Sync in progress…"
      : "Sync";

  return (
    <div className={cn("flex flex-wrap items-center justify-end gap-3", className)}>
      <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
        <Calendar className="size-3.5" strokeWidth={2} />
        <span>Data as of: {formatDataAsOf(dataAsOf ?? last?.finishedAt ?? null)}</span>
      </div>

      {canSync ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleSync}
          disabled={syncBlocked}
          className="gap-1.5"
          aria-busy={syncBlocked}
        >
          <RefreshCw
            className={cn("size-3.5", syncBlocked && "animate-spin")}
            strokeWidth={2}
          />
          {buttonLabel}
        </Button>
      ) : null}
    </div>
  );
}

/** Compact “Last synced” block for PageHeader description. */
export function PacingLastSyncedLabel({
  lastSuccess,
}: {
  lastSuccess: PacingLastSyncInfo | null;
}) {
  if (!lastSuccess) {
    return (
      <p className="text-xs text-muted-foreground">
        Last synced: <span className="font-medium">Not yet</span>
      </p>
    );
  }

  const { date, time } = formatLastSyncedAt(lastSuccess.finishedAt);
  return (
    <p className="text-xs text-muted-foreground">
      <span className="font-semibold text-foreground/80">Last synced:</span>{" "}
      {date}
      {time ? ` · ${time}` : ""}
      {lastSuccess.triggeredByName ? (
        <>
          {" "}
          <span className="text-muted-foreground">
            by {lastSuccess.triggeredByName}
          </span>
        </>
      ) : null}
    </p>
  );
}
