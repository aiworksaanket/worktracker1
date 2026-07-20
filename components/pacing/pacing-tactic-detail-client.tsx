"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Calendar, ClipboardCheck, Upload } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { EmptyState } from "@/components/empty-state";
import { InlineAlert } from "@/components/inline-alert";
import { PageHeader } from "@/components/page-header";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { filterButtonVariants } from "@/components/ui/button";
import { PacingCampaignTable } from "@/components/pacing/pacing-campaign-table";
import { PacingLegend } from "@/components/pacing/pacing-legend";
import { PacingTacticKpiRow } from "@/components/pacing/pacing-tactic-kpi-row";
import { PacingValidationReport } from "@/components/pacing/pacing-validation-report";
import {
  syncPacingView,
  validatePacingConnection,
} from "@/app/(protected)/pacing/actions";
import { PACING_TACTIC_ORDER, tacticNameToSlug } from "@/lib/pacing/constants";
import type { PacingTacticDetailData } from "@/lib/pacing/types";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";

type Props = {
  data: PacingTacticDetailData;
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

export function PacingTacticDetailClient({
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
        toast.success("Connection validation finished");
      } else {
        setValidationReport(null);
        setAdminMessage(result.error);
        toast.error("Validation failed");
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
        toast.success(`Synced ${result.rowsUpserted} row(s)`);
        router.refresh();
      } else {
        setAdminMessage(result.error);
        toast.error("Sync failed");
      }
    });
  }

  return (
    <div className="flex min-h-0 flex-col bg-background">
      <PageHeader
        title={data.tacticName}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: "Campaign Pacing", href: "/pacing" },
              { label: data.viewLabel, href: `/pacing/${data.viewSlug}` },
              { label: data.tacticName },
            ]}
          />
        }
        actions={
          <>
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
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-8 py-4 lg:gap-5">
        <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-col gap-2">
            <span className="text-xs font-semibold tracking-wide text-muted-foreground">
              Tactic
            </span>
            <div className="flex flex-wrap gap-2">
              {PACING_TACTIC_ORDER.map((tacticName) => {
                const slug = tacticNameToSlug(tacticName);
                return (
                  <Link
                    key={slug}
                    href={`/pacing/${data.viewSlug}/${slug}`}
                    className={cn(
                      filterButtonVariants({ active: data.tacticSlug === slug })
                    )}
                  >
                    {tacticName}
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {data.summary.campaignCount === 0 && !data.dataAsOf && (
          <EmptyState
            title="No pacing data synced yet"
            description={
              isAdmin && syncConfigured && liveSyncEnabled
                ? "Click Sync to import live data from Google Sheets."
                : "Ask an admin to sync pacing data for this view."
            }
          />
        )}
        {isAdmin && syncConfigured && !liveSyncEnabled && (
          <InlineAlert variant="info">
            Live sync is disabled. Validate the connection, then enable live sync
            in environment settings to unlock Sync.
          </InlineAlert>
        )}
        {adminMessage && <InlineAlert variant="info">{adminMessage}</InlineAlert>}
        {validationReport && <PacingValidationReport report={validationReport} />}

        <PacingTacticKpiRow summary={data.summary} />

        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-foreground">Campaign table</h3>
          <PacingLegend />
        </div>

        <PacingCampaignTable campaigns={data.campaigns} />
      </div>
    </div>
  );
}
