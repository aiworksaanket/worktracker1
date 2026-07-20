/** Pacing status buckets — thresholds live in lib/pacing/status.ts only. */
export type PacingStatus = "under" | "on" | "over" | "not_live";

/** One synced campaign row (sheet → DB → calculations). */
export type PacingCampaignRow = {
  id?: string;
  pacingViewId: string;
  tacticId: string;
  externalRowKey: string;
  campaignNameRaw: string;
  campaignType: string;
  regionCode: string;
  budget: number;
  amountSpent: number;
  flightStart: string | null;
  flightEnd: string | null;
  pacingPct: number | null;
  pacingStatus: PacingStatus;
  /** Row still present in the latest sync. */
  isActive: boolean;
  /** False when imported but not yet live (e.g. YouTube awaiting Went Live On). */
  isLive: boolean;
};

/** Region rollup for tactic cards. */
export type PacingRegionRollup = {
  regionCode: string;
  sortOrder: number;
  campaignCount: number;
  totalBudget: number;
  totalSpent: number;
  totalExpected: number;
  pacingPct: number | null;
  underCount: number;
  onCount: number;
  overCount: number;
};

/** Per-tactic card data. */
export type PacingTacticSummary = {
  tacticId: string;
  tacticName: string;
  tacticSlug: string;
  campaignCount: number;
  regions: PacingRegionRollup[];
  underCount: number;
  onCount: number;
  overCount: number;
};

/** View-level KPI header (mockup top row). */
export type PacingViewSummary = {
  totalBudget: number;
  amountSpent: number;
  overallPacingPct: number | null;
  campaignCount: number;
  behindCount: number;
  onCount: number;
  overCount: number;
};

/** Full payload for the ITTT July overview page. */
export type PacingOverviewData = {
  viewSlug: string;
  viewLabel: string;
  summary: PacingViewSummary;
  tactics: PacingTacticSummary[];
  dataAsOf: string | null;
  isSampleData: boolean;
};

/** Read-only campaign row for tactic detail tables. */
export type PacingCampaignTableRow = {
  id: string;
  /** Full DV360 name — retained internally, not shown in the table. */
  campaignNameRaw: string;
  /** Region/subregion identifier displayed in the Campaign Name column. */
  regionCode: string;
  wentLiveOn: string;
  totalFlightDays: number | null;
  daysCompleted: number | null;
  daysRemaining: number | null;
  budget: number;
  amountSpent: number;
  remainingBudget: number;
  dailyCap: number | null;
  currentPerDay: number | null;
  pacingPct: number | null;
  pacingStatus: PacingStatus;
  totalSpendPct: number | null;
};

/** Full payload for a tactic detail page. */
export type PacingTacticDetailData = {
  viewSlug: string;
  viewLabel: string;
  tacticId: string;
  tacticName: string;
  tacticSlug: string;
  summary: PacingViewSummary;
  campaigns: PacingCampaignTableRow[];
  dataAsOf: string | null;
};
