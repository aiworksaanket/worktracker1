import { CAMPAIGN_TZ } from "@/lib/timeline";
import { classifyPacingStatus, isPacingEligible } from "@/lib/pacing/status";
import type { PacingCampaignRow, PacingStatus, PacingViewSummary } from "@/lib/pacing/types";

/** Eastern Canada calendar day (YYYY-MM-DD). */
export function easternTodayKey(reference = new Date()): string {
  return reference.toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/**
 * Pacing "as of" date — completed calendar days only (through yesterday
 * in Eastern Canada). Matches the Google Sheet Days Completed convention.
 */
export function easternPacingAsOfKey(reference = new Date()): string {
  const today = easternTodayKey(reference);
  return addCalendarDays(today, -1) ?? today;
}

function parseDayKey(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Avoid Date→UTC shifts for calendar labels; prefer en-CA in campaign TZ.
  const d = new Date(`${trimmed}T12:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/** Inclusive day count between two YYYY-MM-DD keys. */
export function inclusiveDayCount(startKey: string, endKey: string): number {
  const start = new Date(`${startKey}T12:00:00Z`);
  const end = new Date(`${endKey}T12:00:00Z`);
  const ms = end.getTime() - start.getTime();
  return Math.max(1, Math.floor(ms / 86_400_000) + 1);
}

/** Add calendar days to a YYYY-MM-DD key (UTC noon avoids DST edge cases). */
export function addCalendarDays(dayKey: string, days: number): string | null {
  const parsed = parseDayKey(dayKey);
  if (!parsed) return null;
  const d = new Date(`${parsed}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Derive flight end from Went Live On + Total Flight (Days) − 1 day.
 * A 31-day flight starting Jul 1 ends Jul 31 (inclusive).
 */
export function deriveFlightEnd(
  flightStart: string | null,
  flightDays: number
): string | null {
  if (!flightStart || flightDays <= 0) return null;
  const start = parseDayKey(flightStart);
  if (!start) return null;
  return addCalendarDays(start, flightDays - 1);
}

export function expectedSpendToDate(
  budget: number,
  flightStart: string | null,
  flightEnd: string | null,
  asOfKey = easternPacingAsOfKey()
): number {
  const start = parseDayKey(flightStart);
  const end = parseDayKey(flightEnd);
  if (!start || !end || budget <= 0) return 0;

  const totalDays = inclusiveDayCount(start, end);
  const elapsedEnd = asOfKey < end ? asOfKey : end;
  if (elapsedEnd < start) return 0;

  const elapsedDays = inclusiveDayCount(start, elapsedEnd);
  return budget * (elapsedDays / totalDays);
}

export function campaignPacingPct(
  amountSpent: number,
  budget: number,
  flightStart: string | null,
  flightEnd: string | null,
  asOfKey = easternPacingAsOfKey()
): number | null {
  const expected = expectedSpendToDate(budget, flightStart, flightEnd, asOfKey);
  if (expected <= 0) return null;
  return (amountSpent / expected) * 100;
}

export function enrichCampaignRow(
  row: Omit<PacingCampaignRow, "pacingPct" | "pacingStatus">,
  asOfKey = easternPacingAsOfKey()
): PacingCampaignRow {
  if (!row.isLive) {
    return {
      ...row,
      pacingPct: null,
      pacingStatus: "not_live",
    };
  }

  const pacingPct = campaignPacingPct(
    row.amountSpent,
    row.budget,
    row.flightStart,
    row.flightEnd,
    asOfKey
  );
  return {
    ...row,
    pacingPct,
    pacingStatus: classifyPacingStatus(pacingPct),
  };
}

/**
 * Weighted overall pacing — never average campaign percentages.
 * SUM(spent) / SUM(expected) × 100
 */
export function weightedPacingPct(
  rows: Pick<
    PacingCampaignRow,
    "amountSpent" | "budget" | "flightStart" | "flightEnd" | "isActive" | "isLive"
  >[],
  asOfKey = easternPacingAsOfKey()
): number | null {
  let totalSpent = 0;
  let totalExpected = 0;
  for (const row of rows) {
    if (!isPacingEligible(row)) continue;
    totalSpent += row.amountSpent;
    totalExpected += expectedSpendToDate(
      row.budget,
      row.flightStart,
      row.flightEnd,
      asOfKey
    );
  }
  if (totalExpected <= 0) return null;
  return (totalSpent / totalExpected) * 100;
}

export function buildViewSummary(
  rows: PacingCampaignRow[],
  asOfKey = easternPacingAsOfKey()
): PacingViewSummary {
  const eligible = rows.filter(isPacingEligible);
  let totalBudget = 0;
  let amountSpent = 0;
  let behindCount = 0;
  let onCount = 0;
  let overCount = 0;

  for (const row of eligible) {
    totalBudget += row.budget;
    amountSpent += row.amountSpent;
    if (row.pacingStatus === "under") behindCount += 1;
    else if (row.pacingStatus === "over") overCount += 1;
    else if (row.pacingStatus === "on") onCount += 1;
  }

  return {
    totalBudget,
    amountSpent,
    overallPacingPct: weightedPacingPct(rows, asOfKey),
    campaignCount: eligible.length,
    behindCount,
    onCount,
    overCount,
  };
}

export function fmtPct1(value: number | null): string {
  if (value === null || Number.isNaN(value)) return "—";
  return value.toFixed(1);
}

export function fmtCurrency(value: number): string {
  return new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function overallPacingLabel(pct: number | null): string {
  if (pct === null) return "";
  if (pct < 90) return "Under Target";
  if (pct > 100) return "Over Target";
  return "On Target";
}

export type { PacingStatus };
