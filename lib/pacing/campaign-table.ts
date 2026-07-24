import {
  easternPacingAsOfKey,
  enrichCampaignRow,
  fmtPct1,
  inclusiveDayCount,
} from "@/lib/pacing/calculate";
import { reportingRegionsForTactic } from "@/lib/pacing/constants";
import { parseRegionCode } from "@/lib/pacing/parse";
import {
  filterPacingDisplayRegions,
  shouldOmitPacingDisplayRegion,
} from "@/lib/pacing/resolve-campaign";
import type { PacingCampaignRow, PacingCampaignTableRow } from "@/lib/pacing/types";

function formatWentLiveOn(dayKey: string | null): string {
  if (!dayKey) return "—";
  const d = new Date(`${dayKey}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Toronto",
  }).format(d);
}

/** Derive read-only table fields from a synced campaign row. */
export function buildCampaignTableRow(
  row: PacingCampaignRow,
  asOfKey = easternPacingAsOfKey()
): PacingCampaignTableRow {
  const enriched = enrichCampaignRow(row, asOfKey);
  const start = enriched.flightStart;
  const end = enriched.flightEnd;
  const totalFlightDays =
    start && end ? inclusiveDayCount(start, end) : null;

  let daysCompleted: number | null = null;
  let daysRemaining: number | null = null;

  if (start && end && totalFlightDays) {
    const elapsedEnd = asOfKey < end ? asOfKey : end;
    if (elapsedEnd < start) {
      daysCompleted = 0;
      daysRemaining = totalFlightDays;
    } else {
      daysCompleted = inclusiveDayCount(start, elapsedEnd);
      daysRemaining = Math.max(0, totalFlightDays - daysCompleted);
    }
  }

  const remainingBudget = enriched.budget - enriched.amountSpent;
  const dailyCap =
    totalFlightDays && totalFlightDays > 0
      ? enriched.budget / totalFlightDays
      : null;
  const currentPerDay =
    daysCompleted && daysCompleted > 0
      ? enriched.amountSpent / daysCompleted
      : null;
  const totalSpendPct =
    enriched.budget > 0 ? (enriched.amountSpent / enriched.budget) * 100 : null;

  return {
    id: enriched.id ?? enriched.externalRowKey,
    campaignNameRaw: enriched.campaignNameRaw,
    regionCode:
      enriched.regionCode ||
      parseRegionCode(enriched.campaignNameRaw) ||
      enriched.campaignNameRaw,
    wentLiveOn: formatWentLiveOn(start),
    totalFlightDays,
    daysCompleted,
    daysRemaining,
    budget: enriched.budget,
    amountSpent: enriched.amountSpent,
    remainingBudget,
    dailyCap,
    currentPerDay,
    pacingPct: enriched.pacingPct,
    pacingStatus: enriched.pacingStatus,
    totalSpendPct,
  };
}

export function buildCampaignTableRows(
  rows: PacingCampaignRow[],
  tacticName: string,
  campaignType?: string,
  asOfKey = easternPacingAsOfKey()
): PacingCampaignTableRow[] {
  const type = campaignType ?? "";
  const regionOrder = filterPacingDisplayRegions(
    type,
    tacticName,
    reportingRegionsForTactic(tacticName, campaignType)
  );
  const orderIndex = new Map(regionOrder.map((code, index) => [code, index]));

  return rows
    .map((row) => buildCampaignTableRow(row, asOfKey))
    // ITTT YouTube: hide VTDA/BCITDA — only PAC represents Pacific YouTube.
    .filter(
      (row) => !shouldOmitPacingDisplayRegion(type, tacticName, row.regionCode)
    )
    .sort((a, b) => {
      const aOrder = orderIndex.get(a.regionCode) ?? Number.MAX_SAFE_INTEGER;
      const bOrder = orderIndex.get(b.regionCode) ?? Number.MAX_SAFE_INTEGER;
      if (aOrder !== bOrder) return aOrder - bOrder;
      return a.regionCode.localeCompare(b.regionCode);
    });
}

export function fmtTablePct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return `${fmtPct1(value)}%`;
}

export function fmtTableCurrency(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function fmtTableCurrencyPrecise(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}
