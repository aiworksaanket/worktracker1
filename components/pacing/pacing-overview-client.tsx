"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Calendar, ClipboardCheck, Upload } from "lucide-react";

import { cn } from "@/lib/utils";
import { filterButtonVariants } from "@/components/ui/button";
import { PacingKpiRow } from "@/components/pacing/pacing-kpi-row";
import { PacingLegend } from "@/components/pacing/pacing-legend";
import { PacingTacticCard } from "@/components/pacing/pacing-tactic-card";
import { PacingValidationReport } from "@/components/pacing/pacing-validation-report";
import {
  syncPacingView,
  validatePacingConnection,
} from "@/app/(protected)/pacing/actions";
import { PACING_VIEW_LABELS, PACING_VIEW_SLUGS } from "@/lib/pacing/constants";
import type { PacingOverviewData } from "@/lib/pacing/types";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";

type Props = {
  data: PacingOverviewData;
  isAdmin: boolean;
  syncConfigured: boolean;
  liveSyncEnabled: boolean;
};

function formatDataAsOf(iso: string | null): string {
  if (!iso) return "Not synced yet";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not synced yet";
  const fmt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    weekday: "short",
    timeZone: "America/Toronto",
  });
  return fmt.format(d);
}

export function PacingOverviewClient({
  data,
  isAdmin,
  syncConfigured,
  liveSyncEnabled,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [validationReport, setValidationReport] =
    useState<PacingConnectionValidationReport | null>(null);

  const tabs = PACING_VIEW_SLUGS.map((slug) => ({
    slug,
    label: PACING_VIEW_LABELS[slug] ?? slug,
  }));

  function handleValidate() {
    setAdminMessage(null);
    startTransition(async () => {
      const result = await validatePacingConnection();
      if (result.ok) {
        setValidationReport(result.report);
        setAdminMessage(
          result.report.ok
            ? "Validation passed. Review the report below before enabling live sync."
            : "Validation completed with errors. Fix the sheet or column mapping before syncing."
        );
      } else {
        setValidationReport(null);
        setAdminMessage(result.error);
      }
    });
  }

  function handleSync() {
    setAdminMessage(null);
    startTransition(async () => {
      const result = await syncPacingView(data.viewSlug);
      if (result.ok) {
        setAdminMessage(
          `Synced ${result.rowsUpserted} row(s)${
            result.warnings.length > 0
              ? ` (${result.warnings.length} warning(s))`
              : ""
          }.`
        );
        router.refresh();
      } else {
        setAdminMessage(result.error);
      }
    });
  }

  return (
    <div className="flex min-h-0 flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-card/80 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between gap-4 px-8">
          <div>
            <h2 className="text-lg font-bold text-foreground">Campaign Pacing</h2>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
              <Calendar className="size-3.5" strokeWidth={2} />
              <span>Data as of: {formatDataAsOf(data.dataAsOf)}</span>
            </div>
            {isAdmin && syncConfigured && (
              <>
                <button
                  type="button"
                  onClick={handleValidate}
                  disabled={isPending}
                  className={cn(
                    filterButtonVariants({ active: false }),
                    "inline-flex items-center gap-1.5"
                  )}
                >
                  <ClipboardCheck className="size-3.5" strokeWidth={2} />
                  {isPending ? "Validating…" : "Validate Connection"}
                </button>
                {liveSyncEnabled && (
                  <button
                    type="button"
                    onClick={handleSync}
                    disabled={isPending}
                    className={cn(
                      filterButtonVariants({ active: false }),
                      "inline-flex items-center gap-1.5"
                    )}
                  >
                    <Upload className="size-3.5" strokeWidth={2} />
                    {isPending ? "Syncing…" : "Sync"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      <div className="shrink-0 bg-background px-8 pb-1 pt-4">
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Link
              key={tab.slug}
              href={`/pacing/${tab.slug}`}
              className={cn(
                filterButtonVariants({ active: data.viewSlug === tab.slug })
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 p-3 lg:gap-5 lg:p-4">
        {data.summary.campaignCount === 0 && !data.dataAsOf && (
          <div className="rounded-lg border border-dashed border-border bg-muted/30 px-4 py-2 text-sm text-muted-foreground">
            No pacing data synced yet.
            {isAdmin && syncConfigured && liveSyncEnabled
              ? " Click Sync to import live data from Google Sheets."
              : isAdmin && syncConfigured
                ? " Enable live sync in .env.local, then click Sync."
                : ""}
          </div>
        )}
        {isAdmin && syncConfigured && !liveSyncEnabled && (
          <div className="rounded-lg border border-border bg-muted/30 px-4 py-2 text-sm text-muted-foreground">
            Live sync is disabled. Run Validate Connection, then set{" "}
            <code className="font-mono text-xs">PACING_LIVE_SYNC_ENABLED=true</code>{" "}
            in <code className="font-mono text-xs">.env.local</code> to enable the
            Sync button.
          </div>
        )}
        {adminMessage && (
          <div className="rounded-lg border border-border bg-card px-4 py-2 text-sm text-foreground">
            {adminMessage}
          </div>
        )}
        {validationReport && <PacingValidationReport report={validationReport} />}

        <PacingKpiRow summary={data.summary} />

        <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2 md:gap-1.5">
          {data.tactics.map((tactic) => (
            <PacingTacticCard
              key={tactic.tacticId}
              tactic={tactic}
              viewSlug={data.viewSlug}
            />
          ))}
        </div>

        <PacingLegend />
      </div>
    </div>
  );
}
