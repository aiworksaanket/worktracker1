"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import {
  exportCampaignStatusExcel,
  loadCampaignStatusSheet,
  updateCampaignStatusCell,
} from "@/app/(protected)/campaign-status/actions";
import { CampaignStatusLegend } from "@/components/campaign-status/status-legend";
import { CampaignStatusSheetBlock } from "@/components/campaign-status/status-sheet-block";
import { EmptyState } from "@/components/empty-state";
import { InlineAlert } from "@/components/inline-alert";
import { PageHeader } from "@/components/page-header";
import { Button, filterButtonVariants } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  groupStatusBlocksIntoLayoutRows,
  type CampaignStatusCell,
  type CampaignStatusSheet,
} from "@/lib/campaign-status";

export type CampaignStatusOption = {
  id: string;
  name: string;
  campaignType: string;
};

type Props = {
  campaigns: CampaignStatusOption[];
  initialCampaignId: string | null;
  initialSheet: CampaignStatusSheet | null;
  initialError: string | null;
};

/**
 * Campaign Status workspace — Tracker projection as client spreadsheet grids.
 */
export function CampaignStatusWorkspace({
  campaigns,
  initialCampaignId,
  initialSheet,
  initialError,
}: Props) {
  const [campaignId, setCampaignId] = useState(
    initialCampaignId ?? campaigns[0]?.id ?? ""
  );
  const [sheet, setSheet] = useState<CampaignStatusSheet | null>(initialSheet);
  const [activeTacticId, setActiveTacticId] = useState<string>(
    initialSheet?.tabs[0]?.tacticId ?? ""
  );
  const [error, setError] = useState<string | null>(initialError);
  const [isLoading, startLoad] = useTransition();
  const [isExporting, startExport] = useTransition();

  const reload = useCallback((id: string) => {
    if (!id) {
      setSheet(null);
      setActiveTacticId("");
      return;
    }
    startLoad(async () => {
      setError(null);
      const result = await loadCampaignStatusSheet(id);
      if (!result.ok) {
        setError(result.error);
        setSheet(null);
        setActiveTacticId("");
        return;
      }
      setSheet(result.sheet);
      setActiveTacticId((current) => {
        if (current && result.sheet.tabs.some((t) => t.tacticId === current)) {
          return current;
        }
        return result.sheet.tabs[0]?.tacticId ?? "";
      });
    });
  }, []);

  const activeTab = useMemo(
    () => sheet?.tabs.find((t) => t.tacticId === activeTacticId) ?? null,
    [sheet, activeTacticId]
  );

  const layoutRows = useMemo(
    () =>
      activeTab ? groupStatusBlocksIntoLayoutRows(activeTab.blocks) : [],
    [activeTab]
  );

  async function handleCellCommit(
    cell: CampaignStatusCell,
    date: string | null
  ) {
    if (!sheet || cell.itemIds.length === 0) return;
    const result = await updateCampaignStatusCell(
      sheet.campaignId,
      cell.itemIds,
      date
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(date ? "Live date updated" : "Marked Pending");
    reload(sheet.campaignId);
  }

  function handleExport() {
    if (!campaignId) return;
    startExport(async () => {
      const result = await exportCampaignStatusExcel(campaignId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const binary = atob(result.fileBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.fileName;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Excel exported");
    });
  }

  const selectedCampaignName = useMemo(
    () =>
      campaigns.find((c) => c.id === campaignId)?.name ??
      sheet?.campaignName ??
      "",
    [campaigns, campaignId, sheet?.campaignName]
  );

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Campaign Status"
        description="Client status sheet powered by Tracker live dates."
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!campaignId || isExporting || !sheet}
            onClick={handleExport}
          >
            <Download className="size-3.5" />
            {isExporting ? "Exporting…" : "Export Excel"}
          </Button>
        }
      />

      <main className="mx-auto flex max-w-[1440px] flex-col gap-4 px-8 py-5">
        <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex min-w-[240px] flex-col gap-2">
              <span className="text-xs font-semibold tracking-wide text-muted-foreground">
                Campaign
              </span>
              <Select
                value={campaignId || undefined}
                onValueChange={(value) => {
                  if (!value) return;
                  setCampaignId(value);
                  reload(value);
                }}
              >
                <SelectTrigger className="w-[320px]">
                  <SelectValue placeholder="Select campaign">
                    {selectedCampaignName || undefined}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={c.id} label={c.name}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {sheet?.readOnly || isLoading ? (
              <p className="pb-2 text-sm text-muted-foreground">
                {sheet?.readOnly ? "Read-only (Archived)" : null}
                {sheet?.readOnly && isLoading ? " · " : null}
                {isLoading ? "Refreshing…" : null}
              </p>
            ) : null}
          </div>
        </div>

        {error ? <InlineAlert variant="error">{error}</InlineAlert> : null}

        {!campaignId ? (
          <EmptyState
            title="No campaigns"
            description="Create a campaign in Campaign Builder first."
          />
        ) : null}

        {sheet && sheet.tabs.length === 0 ? (
          <EmptyState
            title="No structures yet"
            description="Generate structures in Campaign Builder, then return here. The sheet builds automatically from Tracker items."
          />
        ) : null}

        {sheet && sheet.tabs.length > 0 ? (
          <>
            <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
              <span className="mb-2 block text-xs font-semibold tracking-wide text-muted-foreground">
                Tactic
              </span>
              <div className="flex flex-wrap gap-2">
                {sheet.tabs.map((tab) => (
                  <button
                    key={tab.tacticId}
                    type="button"
                    className={filterButtonVariants({
                      active: tab.tacticId === activeTacticId,
                    })}
                    onClick={() => setActiveTacticId(tab.tacticId)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <CampaignStatusLegend />

            {activeTab ? (
              <div className="flex flex-col gap-5">
                {layoutRows.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-start gap-4 overflow-x-auto pb-1 [scrollbar-gutter:stable]"
                  >
                    {row.blocks.map((block) => (
                      <CampaignStatusSheetBlock
                        key={block.id}
                        block={block}
                        readOnly={sheet.readOnly}
                        onCellCommit={handleCellCommit}
                        className="w-max max-w-none shrink-0"
                      />
                    ))}
                  </div>
                ))}
              </div>
            ) : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
