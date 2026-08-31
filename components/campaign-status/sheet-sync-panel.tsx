"use client";

import { useEffect, useState, useTransition } from "react";
import {
  ExternalLink,
  Link2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unlink,
  Wrench,
} from "lucide-react";
import { toast } from "sonner";

import {
  applyCampaignStatusStructureSync,
  createCampaignStatusSheet,
  getCampaignStatusServiceAccountEmail,
  getCampaignStatusStructureDiff,
  getCampaignStatusSyncState,
  linkCampaignStatusSheet,
  syncCampaignStatusSheet,
  unlinkCampaignStatusSheet,
  verifyCampaignStatusSheet,
  type CampaignStatusSyncState,
} from "@/app/(protected)/campaign-status/actions";
import { StructureMismatchPanel } from "@/components/campaign-status/structure-mismatch-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { CampaignStatusDataVerification } from "@/lib/campaign-status/sheet-sync";
import type { StructureDiff } from "@/lib/campaign-status/structure-diff";

type Props = {
  campaignId: string;
  isAdmin: boolean;
  initialState?: CampaignStatusSyncState;
};

const NEUTRAL_STATE: CampaignStatusSyncState = {
  configured: false,
  syncEnabled: true,
  linked: false,
  spreadsheetId: null,
  spreadsheetUrl: null,
  lastSyncStatus: "never",
  lastSyncedAt: null,
  lastSyncError: null,
  structureMatches: true,
};

/** Numeric, timezone-fixed — never uses the host locale (avoids hydration mismatch). */
function formatTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} ET`;
}

/**
 * "Google Sheet" panel on Campaign Status. Shows connection + sync state and
 * hosts Create / Sync now / Retry, plus the structure mismatch review flow.
 * The read-only status grids and Excel export are unaffected.
 */
export function SheetSyncPanel({ campaignId, isAdmin, initialState }: Props) {
  const [state, setState] = useState<CampaignStatusSyncState>(
    initialState ?? NEUTRAL_STATE
  );
  const [diff, setDiff] = useState<StructureDiff | null>(null);
  const [verification, setVerification] =
    useState<CampaignStatusDataVerification | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [saEmail, setSaEmail] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isStructPending, startStructTransition] = useTransition();
  const [isVerifyPending, startVerifyTransition] = useTransition();

  // Refresh state for the current campaign (no Google call — reads the mapping
  // row + a cheap structure-signature comparison).
  useEffect(() => {
    let active = true;
    getCampaignStatusSyncState(campaignId).then((result) => {
      if (active && result.ok) setState(result.state);
    });
    return () => {
      active = false;
    };
  }, [campaignId]);

  // Load the service-account email so admins know who to share the sheet with.
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    getCampaignStatusServiceAccountEmail().then((result) => {
      if (active && result.ok) setSaEmail(result.email);
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  function handleLink() {
    const value = linkUrl.trim();
    if (!value) {
      toast.error("Paste a Google Sheet link first");
      return;
    }
    startTransition(async () => {
      const result = await linkCampaignStatusSheet(campaignId, value);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      setLinkUrl("");
      toast.success("Google Sheet linked");
    });
  }

  function handleCreate() {
    startTransition(async () => {
      const result = await createCampaignStatusSheet(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      toast.success("Google Sheet created");
    });
  }

  function handleSync() {
    startTransition(async () => {
      const result = await syncCampaignStatusSheet(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      if (result.state.lastSyncStatus === "failed") {
        toast.error("Sheet sync failed — try again");
      } else if (result.state.linked && result.state.structureMatches) {
        toast.success("Google Sheet synced");
      }
    });
  }

  function handleRebuild() {
    startStructTransition(async () => {
      const result = await applyCampaignStatusStructureSync(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      toast.success("Sheet layout rebuilt");
    });
  }

  function handleUnlink() {
    startTransition(async () => {
      const result = await unlinkCampaignStatusSheet(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      setDiff(null);
      setVerification(null);
      toast.success("Google Sheet unlinked");
    });
  }

  function handleVerify() {
    startVerifyTransition(async () => {
      const result = await verifyCampaignStatusSheet(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setVerification(result.verification);
      if (result.verification.matches) {
        toast.success(
          `Sheet matches WorkTracker (${result.verification.checkedCells} cells)`
        );
      } else {
        const count =
          result.verification.mismatches.length +
          result.verification.missingTabs.length;
        toast.warning(`${count} difference${count === 1 ? "" : "s"} found`);
      }
    });
  }

  function handleReviewDiff() {
    startStructTransition(async () => {
      const result = await getCampaignStatusStructureDiff(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setDiff(result.diff);
    });
  }

  function handleSyncStructure() {
    startStructTransition(async () => {
      const result = await applyCampaignStatusStructureSync(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setState(result.state);
      setDiff(null);
      toast.success("Structure synced");
    });
  }

  const busy = isPending || isStructPending || isVerifyPending;

  // Sync disabled / not configured.
  if (!state.syncEnabled) {
    return (
      <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <PanelHeader />
        <p className="mt-2 text-sm text-muted-foreground">
          Live Google Sheet sync is turned off. Set{" "}
          <code className="rounded bg-muted px-1 py-0.5 text-xs">
            CAMPAIGN_STATUS_SYNC_ENABLED=true
          </code>{" "}
          after the service account has Sheets write and Drive access.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-center gap-2.5">
          <PanelHeader />
          <StatusBadge state={state} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {state.linked && state.spreadsheetUrl ? (
            <>
              <a
                href={state.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
              >
                <ExternalLink className="size-3.5" />
                Open sheet
              </a>
              <span
                aria-hidden="true"
                className="mx-0.5 hidden h-5 w-px bg-border sm:block"
              />
            </>
          ) : null}

          {!state.linked && isAdmin ? (
            <Button type="button" size="sm" onClick={handleCreate} disabled={busy}>
              <Plus className="size-3.5" />
              {isPending ? "Creating…" : "Create Sheet"}
            </Button>
          ) : null}

          {state.linked && state.structureMatches ? (
            <Button type="button" size="sm" onClick={handleSync} disabled={busy}>
              <RefreshCw
                className={cn(
                  "size-3.5",
                  isPending && "animate-spin motion-reduce:animate-none"
                )}
              />
              {state.lastSyncStatus === "failed"
                ? isPending
                  ? "Retrying…"
                  : "Retry Sync"
                : isPending
                  ? "Syncing…"
                  : "Sync now"}
            </Button>
          ) : null}

          {state.linked ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleVerify}
              disabled={busy}
            >
              <ShieldCheck className="size-3.5" />
              {isVerifyPending ? "Checking…" : "Verify data"}
            </Button>
          ) : null}

          {state.linked && state.structureMatches && isAdmin ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleRebuild}
              disabled={busy}
            >
              <Wrench className="size-3.5" />
              {isStructPending ? "Rebuilding…" : "Rebuild layout"}
            </Button>
          ) : null}

          {state.linked && isAdmin ? (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              onClick={handleUnlink}
              disabled={busy}
            >
              <Unlink className="size-3.5" />
              Unlink
            </Button>
          ) : null}
        </div>
      </div>

      {state.linked ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Last synced: {formatTimestamp(state.lastSyncedAt)}
          {state.lastSyncError ? (
            <span className="text-destructive"> · {state.lastSyncError}</span>
          ) : null}
        </p>
      ) : (
        <p className="mt-2 text-xs text-muted-foreground">
          {isAdmin
            ? "No sheet linked yet. Create one, or link an existing sheet below to start syncing Tracker status to the client."
            : "No Google Sheet linked yet. Ask an admin to create one."}
        </p>
      )}

      {verification ? (
        <div
          className={cn(
            "mt-3 rounded-lg border p-3",
            verification.matches
              ? "border-status-on/30 bg-status-on/10"
              : "border-amber-500/30 bg-amber-500/10"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <ShieldCheck
                className={cn(
                  "size-3.5",
                  verification.matches
                    ? "text-status-on"
                    : "text-amber-600 dark:text-amber-400"
                )}
              />
              {verification.matches
                ? `Sheet matches WorkTracker (${verification.checkedCells} cells checked)`
                : `Differences found (${verification.checkedCells} cells checked)`}
            </p>
            <button
              type="button"
              onClick={() => setVerification(null)}
              className="rounded text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              Dismiss
            </button>
          </div>

          {verification.missingTabs.length > 0 ? (
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">
              Missing tabs: {verification.missingTabs.join(", ")}
            </p>
          ) : null}

          {verification.mismatches.length > 0 ? (
            <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto">
              {verification.mismatches.map((m) => (
                <li
                  key={`${m.tacticLabel}|${m.blockTitle}|${m.language}|${m.nameplate}`}
                  className="text-xs text-foreground/80"
                >
                  <span className="font-medium">
                    {m.blockTitle} · {m.language} · {m.nameplate}
                  </span>
                  : WorkTracker{" "}
                  <code className="rounded bg-background/70 px-1">{m.expected}</code>{" "}
                  vs Sheet{" "}
                  <code className="rounded bg-background/70 px-1">{m.actual}</code>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {!state.linked && isAdmin ? (
        <div className="mt-3 rounded-lg border border-dashed border-border p-3">
          <p className="text-xs font-semibold text-foreground">
            Link an existing Google Sheet (testing)
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Paste a sheet URL. If it&apos;s empty the structure is built; if it
            already has the structure it&apos;s verified and synced. First share
            the sheet as <span className="font-medium">Editor</span> with{" "}
            {saEmail ? (
              <code className="rounded bg-muted px-1 py-0.5">{saEmail}</code>
            ) : (
              "the service-account email"
            )}
            .
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Input
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/…"
              className="h-8 max-w-md flex-1"
              disabled={busy}
            />
            <Button
              type="button"
              size="sm"
              onClick={handleLink}
              disabled={busy}
            >
              <Link2 className="size-3.5" />
              {isPending ? "Linking…" : "Link sheet"}
            </Button>
          </div>
        </div>
      ) : null}

      {state.linked && !state.structureMatches ? (
        <div className="mt-3">
          {diff ? (
            <StructureMismatchPanel
              diff={diff}
              isAdmin={isAdmin}
              isSyncing={isStructPending}
              onSyncStructure={handleSyncStructure}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5">
              <p className="text-sm text-amber-700 dark:text-amber-300">
                Structure mismatch — the sheet differs from Campaign Builder.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleReviewDiff}
                disabled={busy}
              >
                {isStructPending ? "Loading…" : "Review Differences"}
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function PanelHeader() {
  return (
    <span className="text-xs font-semibold tracking-wide text-muted-foreground">
      Google Sheet
    </span>
  );
}

function StatusBadge({ state }: { state: CampaignStatusSyncState }) {
  const { dot, label, className } = badgeStyle(state);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium",
        className
      )}
    >
      <span className={cn("size-1.5 rounded-full", dot)} />
      {label}
    </span>
  );
}

function badgeStyle(state: CampaignStatusSyncState): {
  dot: string;
  label: string;
  className: string;
} {
  const muted = "border-border bg-muted/40 text-muted-foreground";
  if (!state.linked) {
    return { dot: "bg-muted-foreground/50", label: "Not linked", className: muted };
  }
  if (!state.structureMatches) {
    return {
      dot: "bg-amber-500",
      label: "Needs structure sync",
      className:
        "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400",
    };
  }
  if (state.lastSyncStatus === "failed") {
    return {
      dot: "bg-destructive",
      label: "Sync failed",
      className: "border-destructive/30 bg-destructive/10 text-destructive",
    };
  }
  if (state.lastSyncStatus === "success") {
    return {
      dot: "bg-status-on",
      label: "Connected",
      className: "border-status-on/30 bg-status-on/10 text-status-on",
    };
  }
  return { dot: "bg-muted-foreground/50", label: "Not synced", className: muted };
}
