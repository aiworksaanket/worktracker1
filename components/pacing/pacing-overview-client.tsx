"use client";

import { useState, useTransition } from "react";
import { ClipboardCheck } from "lucide-react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { filterButtonVariants } from "@/components/ui/button";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { EmptyState } from "@/components/empty-state";
import { InlineAlert } from "@/components/inline-alert";
import { PageHeader } from "@/components/page-header";
import { PacingKpiRow } from "@/components/pacing/pacing-kpi-row";
import { PacingLegend } from "@/components/pacing/pacing-legend";
import { PacingTacticCard } from "@/components/pacing/pacing-tactic-card";
import {
  PacingLastSyncedLabel,
  PacingSyncControl,
} from "@/components/pacing/pacing-sync-control";
import { PacingValidationReport } from "@/components/pacing/pacing-validation-report";
import { validatePacingConnection } from "@/app/(protected)/pacing/actions";
import type { PacingSyncStatus } from "@/app/(protected)/pacing/actions";
import type { PacingOverviewData } from "@/lib/pacing/types";
import type { PacingConnectionValidationReport } from "@/lib/pacing-sync/validate-connection";

type Props = {
  data: PacingOverviewData;
  isAdmin: boolean;
  syncStatus: PacingSyncStatus;
};

export function PacingOverviewClient({ data, isAdmin, syncStatus }: Props) {
  const [isPending, startTransition] = useTransition();
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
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

  return (
    <div className="flex min-h-0 flex-col bg-background">
      <PageHeader
        title={data.viewLabel}
        breadcrumbs={
          <Breadcrumbs
            items={[
              { label: "Campaign Pacing", href: "/pacing" },
              { label: data.viewLabel },
            ]}
          />
        }
        description={
          <PacingLastSyncedLabel lastSuccess={syncStatus.lastSuccess} />
        }
        actions={
          <>
            <PacingSyncControl
              viewSlug={data.viewSlug}
              initialStatus={syncStatus}
              dataAsOf={data.dataAsOf}
            />
            {isAdmin && syncStatus.configured && (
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
            )}
          </>
        }
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-4 px-8 py-4 lg:gap-5">
        {data.summary.campaignCount === 0 && !data.dataAsOf && (
          <EmptyState
            title="No pacing data synced yet"
            description={
              syncStatus.configured && syncStatus.liveSyncEnabled
                ? "Click Sync to import live data from Google Sheets."
                : isAdmin && syncStatus.configured
                  ? "Validate the connection, then enable live sync in environment settings."
                  : "Ask an admin to enable live sync, then use Sync to import data."
            }
          />
        )}
        {isAdmin && syncStatus.configured && !syncStatus.liveSyncEnabled && (
          <div>
            <button
              type="button"
              onClick={() => setAdminOpen((v) => !v)}
              className="text-xs font-semibold text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              {adminOpen ? "Hide admin setup notes" : "Show admin setup notes"}
            </button>
            {adminOpen ? (
              <InlineAlert variant="info" className="mt-2">
                Live sync is disabled. Run Validate Connection, then enable live
                sync in your environment configuration to unlock the Sync button.
              </InlineAlert>
            ) : null}
          </div>
        )}
        {adminMessage && <InlineAlert variant="info">{adminMessage}</InlineAlert>}
        {validationReport && <PacingValidationReport report={validationReport} />}

        {(data.summary.campaignCount > 0 || data.dataAsOf) && (
          <>
            <PacingKpiRow summary={data.summary} />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
              {data.tactics.map((tactic) => (
                <PacingTacticCard
                  key={tactic.tacticId}
                  tactic={tactic}
                  viewSlug={data.viewSlug}
                />
              ))}
            </div>

            <PacingLegend />
          </>
        )}
      </div>
    </div>
  );
}
