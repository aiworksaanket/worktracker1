import { enrichCampaignRow, expectedSpendToDate } from "@/lib/pacing/calculate";
import { ITTT_JULY_VIEW_SLUG, PACING_TACTIC_ORDER, reportingRegionsForTactic, tacticNameToSlug } from "@/lib/pacing/constants";
import { buildOverviewFromRows } from "@/lib/pacing/rollups";
import type { PacingCampaignRow, PacingOverviewData } from "@/lib/pacing/types";

/** Sample pacing % per region (from approved mockup — Display tactic). */
const SAMPLE_DISPLAY_PCT: Record<string, number> = {
  OTDA: 98.2,
  SWOTDA: 104.4,
  NOTDA: 81.3,
  PRA: 96.4,
  VTDA: 78.6,
  BCITDA: 99.1,
  ATL: 101.2,
};

const SAMPLE_DEMAND_GEN_PCT: Record<string, number> = {
  OTDA: 97.5,
  SWOTDA: 102.1,
  NOTDA: 95.8,
  PRA: 99.3,
  VTDA: 89.4,
  BCITDA: 98.7,
  ATL: 100.5,
};

const SAMPLE_SOCIAL_PCT: Record<string, number> = {
  OTDA: 88.4,
  SWOTDA: 101.2,
  NOTDA: 83.7,
  PRA: 92.1,
  VTDA: 78.6,
  BCITDA: 95.0,
  ATL: 100.2,
};

const SAMPLE_YOUTUBE_PCT: Record<string, number> = {
  OTDA: 105.3,
  SWOTDA: 107.6,
  NOTDA: 98.7,
  PRA: 104.2,
  VTDA: 106.1,
  ATL: 103.4,
};

const SAMPLE_BY_TACTIC: Record<string, Record<string, number>> = {
  Display: SAMPLE_DISPLAY_PCT,
  "Demand Gen": SAMPLE_DEMAND_GEN_PCT,
  Social: SAMPLE_SOCIAL_PCT,
  YouTube: SAMPLE_YOUTUBE_PCT,
};

function buildSampleRows(tacticIdByName: Map<string, string>): PacingCampaignRow[] {
  const viewId = "sample-view";
  const flightStart = "2026-07-01";
  const flightEnd = "2026-07-31";
  const rows: PacingCampaignRow[] = [];
  let idx = 0;

  for (const tacticName of PACING_TACTIC_ORDER) {
    const tacticId = tacticIdByName.get(tacticName) ?? tacticName;
    const pcts = SAMPLE_BY_TACTIC[tacticName] ?? {};
    for (const regionCode of reportingRegionsForTactic(tacticName)) {
      const pacingPct = pcts[regionCode] ?? 95;
      const budget = 80_000 + idx * 5_000;
      const expected = expectedSpendToDate(budget, flightStart, flightEnd);
      const amountSpent = expected * (pacingPct / 100);
      idx += 1;
      rows.push(
        enrichCampaignRow({
          pacingViewId: viewId,
          tacticId,
          externalRowKey: `sample-${tacticName}-${regionCode}`,
          campaignNameRaw: `ITTT JanDec ${regionCode} Sample ${tacticName} July`,
          campaignType: "ITTT",
          regionCode,
          budget,
          amountSpent,
          flightStart,
          flightEnd,
          isActive: true,
          isLive: true,
        })
      );
    }
  }
  return rows;
}

export function buildSampleOverview(
  tacticIdByName: Map<string, string>
): PacingOverviewData {
  const rows = buildSampleRows(tacticIdByName);
  const expectedFn = (row: PacingCampaignRow) =>
    expectedSpendToDate(row.budget, row.flightStart, row.flightEnd);

  return buildOverviewFromRows(
    ITTT_JULY_VIEW_SLUG,
    "ITTT July",
    rows,
    tacticIdByName,
    expectedFn,
    null,
    true
  );
}

export function tacticDetailHref(viewSlug: string, tacticSlug: string): string {
  return `/pacing/${viewSlug}/${tacticSlug}`;
}

export { tacticNameToSlug };
