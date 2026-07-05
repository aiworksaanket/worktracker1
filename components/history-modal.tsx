"use client";

import { useEffect, useMemo, useState } from "react";
import { Calendar, X } from "lucide-react";

import { createClient } from "@/lib/supabase/client";
import { CAMPAIGN_TZ } from "@/lib/timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

const ALL_CAMPAIGNS = "all";

type HistoryRow = {
  id: string;
  old_status: string;
  new_status: string;
  created_at: string;
  campaign_id: string;
  tracker_item_id: string;
  nameplates: { name: string } | null;
  languages: { code: string } | null;
  profiles: { full_name: string | null } | null;
};

type StructureRow = {
  id: string;
  region_name: string;
  campaign_id: string;
  tactics: { name: string } | null;
};

type ItemRow = {
  id: string;
  campaign_structure_id: string;
};

type TypeRegionRow = {
  region_name: string;
  parent_region_name: string | null;
  campaign_types: { name: string } | null;
};

type CampaignRow = {
  id: string;
  campaign_type: string;
};

type DisplayHistoryRow = HistoryRow & {
  campaignType: string;
  dayKey: string;
  region: string;
  tactic: string;
};

function buildRegionLabel(
  leafRegion: string,
  campaignType: string,
  parentByTypeLeaf: Map<string, string>
): string {
  const parent = parentByTypeLeaf.get(`${campaignType}\u0000${leafRegion}`);
  return parent ? `${parent} - ${leafRegion}` : leafRegion;
}

/** Eastern Canada date key (YYYY-MM-DD) for filtering. */
function campaignDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/** Display timestamp in Canadian campaign time for all users. */
function formatCampaignTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;

  const datePart = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: CAMPAIGN_TZ,
  }).format(d);

  const timePart = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: CAMPAIGN_TZ,
  }).format(d);

  return `${datePart} • ${timePart}`;
}

/**
 * Modal that lazily fetches and displays the status-change history for a
 * campaign. Read-only — no editing, no undo.
 */
export function HistoryModal({
  campaignId,
  campaignTypeOptions = [],
  open,
  onClose,
}: {
  campaignId: string;
  campaignTypeOptions?: string[];
  open: boolean;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<DisplayHistoryRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [typeFilter, setTypeFilter] = useState<string>(ALL_CAMPAIGNS);
  const [dateFilter, setDateFilter] = useState<string>("");

  const showTypeFilter = campaignTypeOptions.length > 0;

  useEffect(() => {
    if (!open) return;

    setLoading(true);
    setTypeFilter(ALL_CAMPAIGNS);
    setDateFilter("");

    const supabase = createClient();
    const scopeAllTypes = campaignTypeOptions.length > 0;

    Promise.all([
      supabase.from("campaigns").select("id, campaign_type").returns<CampaignRow[]>(),
      supabase
        .from("campaign_tracker_history")
        .select("*, nameplates(name), languages(code), profiles(full_name)")
        .order("created_at", { ascending: false })
        .returns<HistoryRow[]>(),
      supabase
        .from("campaign_tracker_items")
        .select("id, campaign_structure_id")
        .returns<ItemRow[]>(),
      supabase
        .from("campaign_structures")
        .select("id, region_name, campaign_id, tactics(name)")
        .returns<StructureRow[]>(),
      supabase
        .from("campaign_type_regions")
        .select("region_name, parent_region_name, campaign_types(name)")
        .returns<TypeRegionRow[]>(),
    ]).then(
      ([
        { data: campaigns },
        { data: history },
        { data: items },
        { data: structures },
        { data: typeRegions },
      ]) => {
      const campaignTypeById = new Map(
        (campaigns ?? []).map((c) => [c.id, c.campaign_type])
      );
      const structureById = new Map((structures ?? []).map((s) => [s.id, s]));
      const itemStructureId = new Map(
        (items ?? []).map((i) => [i.id, i.campaign_structure_id])
      );
      const parentByTypeLeaf = new Map<string, string>();
      for (const r of typeRegions ?? []) {
        const type = r.campaign_types?.name;
        if (type && r.parent_region_name) {
          parentByTypeLeaf.set(`${type}\u0000${r.region_name}`, r.parent_region_name);
        }
      }

      const displayRows = (history ?? [])
        .filter((row) => scopeAllTypes || row.campaign_id === campaignId)
        .map((row) => {
          const campaignType = campaignTypeById.get(row.campaign_id) ?? "Unknown";
          const structureId = itemStructureId.get(row.tracker_item_id);
          const structure = structureId ? structureById.get(structureId) : undefined;

          return {
            ...row,
            campaignType,
            dayKey: campaignDayKey(row.created_at),
            region: structure
              ? buildRegionLabel(
                  structure.region_name,
                  campaignType,
                  parentByTypeLeaf
                )
              : "—",
            tactic: structure?.tactics?.name ?? "—",
          };
        });

      setRows(displayRows);
      setLoading(false);
    });
  }, [open, campaignId, campaignTypeOptions.length]);

  const filteredRows = useMemo(() => {
    return rows.filter((row) => {
      if (typeFilter !== ALL_CAMPAIGNS && row.campaignType !== typeFilter) {
        return false;
      }
      if (dateFilter && row.dayKey !== dateFilter) {
        return false;
      }
      return true;
    });
  }, [rows, typeFilter, dateFilter]);

  const emptyMessage =
    rows.length === 0
      ? "No history yet."
      : "No history found for the selected Campaign Type and Date.";

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-4xl" showCloseButton>
        <DialogHeader>
          <DialogTitle>History</DialogTitle>
        </DialogHeader>

        <div className="sticky top-0 z-10 shrink-0 space-y-3 border-b border-border bg-popover pb-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            {showTypeFilter && (
              <div className="min-w-0 flex-1 space-y-1">
                <label
                  htmlFor="history-type-filter"
                  className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Campaign Type
                </label>
                <Select
                  value={typeFilter}
                  onValueChange={(value) => setTypeFilter(value ?? ALL_CAMPAIGNS)}
                >
                  <SelectTrigger id="history-type-filter" className="w-full">
                    <SelectValue placeholder="All Campaigns" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_CAMPAIGNS}>All Campaigns</SelectItem>
                    {campaignTypeOptions.map((type) => (
                      <SelectItem key={type} value={type}>
                        {type}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="min-w-0 flex-1 space-y-1">
              <label
                htmlFor="history-date-filter"
                className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground"
              >
                Date
              </label>
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Calendar className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="history-date-filter"
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="pl-8"
                  />
                </div>
                {dateFilter && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDateFilter("")}
                    aria-label="Clear date filter"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 py-4" aria-busy="true" aria-label="Loading history">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : filteredRows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {emptyMessage}
          </p>
        ) : (
          <div className="max-h-[55vh] min-h-0 flex-1 overflow-auto">
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="sticky top-0 bg-popover">
                <tr className="border-b">
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    Region
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    Tactic
                  </th>
                  <th className="min-w-[14rem] py-2 pr-2 text-left font-medium text-muted-foreground">
                    Nameplate
                  </th>
                  <th className="py-2 pl-0 pr-4 text-left font-medium text-muted-foreground">
                    Language
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    From
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    To
                  </th>
                  <th className="py-2 pr-4 text-left font-medium text-muted-foreground">
                    User
                  </th>
                  <th className="py-2 text-left font-medium text-muted-foreground">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((row) => (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="py-2 pr-4">{row.region}</td>
                    <td className="py-2 pr-4">{row.tactic}</td>
                    <td className="min-w-[14rem] py-2 pr-2 whitespace-nowrap">
                      {row.nameplates?.name ?? "—"}
                    </td>
                    <td className="py-2 pl-0 pr-4">
                      {row.languages?.code ?? "—"}
                    </td>
                    <td className="py-2 pr-4 capitalize">{row.old_status}</td>
                    <td className="py-2 pr-4 capitalize">{row.new_status}</td>
                    <td className="py-2 pr-4">
                      {row.profiles?.full_name ?? "—"}
                    </td>
                    <td className="py-2 text-muted-foreground">
                      {formatCampaignTimestamp(row.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}
