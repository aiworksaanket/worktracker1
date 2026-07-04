import { CAMPAIGN_TZ } from "@/lib/timeline";

/** Today's date in Eastern Canada (YYYY-MM-DD) — used when items move to Live. */
export function campaignTodayKey(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: CAMPAIGN_TZ });
}

/** Convert a stored go_live_date to an ISO timestamp for timeline grouping. */
export function goLiveDateToIso(date: string): string {
  return `${date}T12:00:00Z`;
}
