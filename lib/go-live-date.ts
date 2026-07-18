import { CAMPAIGN_TZ } from "@/lib/timeline";

/** Today's date in Eastern Canada (YYYY-MM-DD) — used when items move to Live. */
export function campaignTodayKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/** Convert a stored go_live_date to an ISO timestamp for timeline grouping. */
export function goLiveDateToIso(date: string): string {
  return `${date}T12:00:00Z`;
}

/** Compact DD/M label for tracker Change Date chips (e.g. "17/7", "03/8"). */
export function formatGoLiveDateChip(date: string): string | null {
  const match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const day = match[3];
  const month = String(parseInt(match[2], 10));
  return `${day}/${month}`;
}
