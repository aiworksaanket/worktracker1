import { buildViewSummary } from "@/lib/pacing/calculate";
import { isPacingEligible } from "@/lib/pacing/status";
import {
  PACING_TACTIC_ORDER,
  reportingRegionsForTactic,
  tacticNameToSlug,
} from "@/lib/pacing/constants";
import { filterPacingDisplayRegions } from "@/lib/pacing/resolve-campaign";
import type {
  PacingCampaignRow,
  PacingRegionRollup,
  PacingTacticSummary,
  PacingViewSummary,
} from "@/lib/pacing/types";

export function buildRegionRollupsForTacticAccurate(
  tacticName: string,
  rows: PacingCampaignRow[],
  expectedFn: (row: PacingCampaignRow) => number,
  campaignType?: string
): PacingRegionRollup[] {
  const regionOrder = filterPacingDisplayRegions(
    campaignType ?? "",
    tacticName,
    reportingRegionsForTactic(tacticName, campaignType)
  );
  const eligible = rows.filter(isPacingEligible);

  return regionOrder.map((regionCode, index) => {
    const regionRows = eligible.filter(
      (r) => r.regionCode.trim().toUpperCase() === regionCode
    );
    let totalBudget = 0;
    let totalSpent = 0;
    let totalExpected = 0;
    let underCount = 0;
    let onCount = 0;
    let overCount = 0;

    for (const row of regionRows) {
      totalBudget += row.budget;
      totalSpent += row.amountSpent;
      totalExpected += expectedFn(row);
      if (row.pacingStatus === "under") underCount += 1;
      else if (row.pacingStatus === "over") overCount += 1;
      else onCount += 1;
    }

    const pacingPct =
      totalExpected > 0 ? (totalSpent / totalExpected) * 100 : null;

    return {
      regionCode,
      sortOrder: index,
      campaignCount: regionRows.length,
      totalBudget,
      totalSpent,
      totalExpected,
      pacingPct,
      underCount,
      onCount,
      overCount,
    };
  });
}

export function buildTacticSummaries(
  rows: PacingCampaignRow[],
  tacticIdByName: Map<string, string>,
  expectedFn: (row: PacingCampaignRow) => number,
  campaignType?: string
): PacingTacticSummary[] {
  return PACING_TACTIC_ORDER.map((tacticName) => {
    const tacticId = tacticIdByName.get(tacticName) ?? tacticName;
    const tacticRows = rows.filter(
      (r) =>
        isPacingEligible(r) &&
        (r.tacticId === tacticId || r.tacticId === tacticName)
    );
    const regions = buildRegionRollupsForTacticAccurate(
      tacticName,
      tacticRows,
      expectedFn,
      campaignType
    );
    let underCount = 0;
    let onCount = 0;
    let overCount = 0;
    for (const row of tacticRows) {
      if (row.pacingStatus === "under") underCount += 1;
      else if (row.pacingStatus === "over") overCount += 1;
      else onCount += 1;
    }
    return {
      tacticId,
      tacticName,
      tacticSlug: tacticNameToSlug(tacticName),
      campaignCount: tacticRows.length,
      regions,
      underCount,
      onCount,
      overCount,
    };
  });
}

export function buildOverviewFromRows(
  viewSlug: string,
  viewLabel: string,
  rows: PacingCampaignRow[],
  tacticIdByName: Map<string, string>,
  expectedFn: (row: PacingCampaignRow) => number,
  dataAsOf: string | null,
  isSampleData: boolean,
  campaignType?: string
) {
  const summary: PacingViewSummary = buildViewSummary(rows);
  const tactics = buildTacticSummaries(rows, tacticIdByName, expectedFn, campaignType);
  return {
    viewSlug,
    viewLabel,
    summary,
    tactics,
    dataAsOf,
    isSampleData,
  };
}
