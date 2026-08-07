import type { CampaignStatusBlock } from "@/lib/campaign-status/types";
import { TIMELINE_SUBREGION_ORDER } from "@/lib/timeline";

/**
 * Layout row keys for Campaign Status sheet blocks.
 * Matches client spreadsheet geography — no section headers in the UI.
 */
export type CampaignStatusLayoutRowKey = "CEN" | "PAC" | "PRA_ATL" | "OTHER";

export type CampaignStatusLayoutRow = {
  key: CampaignStatusLayoutRowKey;
  blocks: CampaignStatusBlock[];
};

const LEAF_RANK = new Map<string, number>(
  TIMELINE_SUBREGION_ORDER.map((leaf, index) => [leaf, index])
);

function leafRank(leaf: string): number {
  return LEAF_RANK.get(leaf) ?? Number.MAX_SAFE_INTEGER;
}

function primaryLeaf(block: CampaignStatusBlock): string {
  return block.regionLeaves[0] ?? "";
}

function compareBlocks(a: CampaignStatusBlock, b: CampaignStatusBlock): number {
  const leaf =
    leafRank(primaryLeaf(a)) - leafRank(primaryLeaf(b)) ||
    primaryLeaf(a).localeCompare(primaryLeaf(b));
  if (leaf !== 0) return leaf;
  return (
    a.variant.localeCompare(b.variant) || a.title.localeCompare(b.title)
  );
}

function rowKeyForBlock(block: CampaignStatusBlock): CampaignStatusLayoutRowKey {
  if (block.regionParent === "CEN") return "CEN";
  if (block.regionParent === "PAC") return "PAC";
  if (block.regionParent === "PRA" || primaryLeaf(block) === "ATL") {
    return "PRA_ATL";
  }
  return "OTHER";
}

const ROW_ORDER: CampaignStatusLayoutRowKey[] = [
  "CEN",
  "PAC",
  "PRA_ATL",
  "OTHER",
];

/**
 * Group sheet blocks into logical horizontal rows:
 * 1. CEN leaves (OTDA, SWOTDA, NOTDA)
 * 2. PAC leaves (VTDA, BCITDA)
 * 3. PRA + ATL (and other standalones)
 *
 * Empty groups are omitted. Pure layout helper — does not change sheet data.
 */
export function groupStatusBlocksIntoLayoutRows(
  blocks: CampaignStatusBlock[]
): CampaignStatusLayoutRow[] {
  const buckets = new Map<CampaignStatusLayoutRowKey, CampaignStatusBlock[]>();
  for (const key of ROW_ORDER) buckets.set(key, []);

  for (const block of blocks) {
    buckets.get(rowKeyForBlock(block))!.push(block);
  }

  const rows: CampaignStatusLayoutRow[] = [];
  for (const key of ROW_ORDER) {
    const list = buckets.get(key) ?? [];
    if (list.length === 0) continue;
    rows.push({
      key,
      blocks: [...list].sort(compareBlocks),
    });
  }
  return rows;
}
