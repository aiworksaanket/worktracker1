/**
 * Campaign-type templates for the Structure Builder V2.
 *
 * Each template defines:
 *  - A region/sub-region hierarchy (sub-regions stored as region_name in DB)
 *  - Default language codes pre-selected per region
 *  - The ordered set of tactics supported by this campaign type
 *
 * Language codes are matched to real language IDs at runtime; if a code is
 * not in the DB yet, it is silently skipped.
 */

// ── Core types ────────────────────────────────────────────────────────────────

export type RegionNode = {
  /** Leaf region name — stored as `region_name` in campaign_structures. */
  region: string;
  /**
   * Parent group label (display-only, never persisted).
   * null = top-level region (no parent group).
   */
  parent: string | null;
  /** Language codes pre-selected for this region. */
  defaultLanguageCodes: string[];
};

export type CampaignTemplate = {
  displayName: string;
  /** Ordered list of region nodes, with optional parent grouping. */
  regions: RegionNode[];
  /**
   * Tactic names (must match the `tactics` table) that apply to this type.
   * All tactics are applicable by default; this is used for ordering.
   */
  tacticNames: string[];
};

// ── Templates ─────────────────────────────────────────────────────────────────

export const CAMPAIGN_TEMPLATES: Record<string, CampaignTemplate> = {
  "P&S": {
    displayName: "P&S",
    regions: [
      {
        region: "OTDA",
        parent: null,
        defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN", "ARB", "SPN"],
      },
      {
        region: "MTDA",
        parent: null,
        defaultLanguageCodes: ["FRE"],
      },
      {
        region: "SSM",
        parent: null,
        defaultLanguageCodes: [],
      },
    ],
    tacticNames: ["Display", "Demand Gen", "YouTube", "Social", "3P Tags"],
  },

  ITTT: {
    displayName: "ITTT",
    regions: [
      // CEN group
      {
        region: "OTDA",
        parent: "CEN",
        defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN", "ARB", "SPN"],
      },
      {
        region: "SWOTDA",
        parent: "CEN",
        defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN"],
      },
      {
        region: "NOTDA",
        parent: "CEN",
        defaultLanguageCodes: ["CHS", "CHT"],
      },
      // PAC group
      {
        region: "VTDA",
        parent: "PAC",
        defaultLanguageCodes: ["CHT", "FIL", "HIN"],
      },
      {
        region: "BCITDA",
        parent: "PAC",
        defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN"],
      },
      // PRA group
      { region: "AB", parent: "PRA", defaultLanguageCodes: ["FRE"] },
      { region: "MB", parent: "PRA", defaultLanguageCodes: ["FRE"] },
      { region: "SK", parent: "PRA", defaultLanguageCodes: ["FRE"] },
      // Standalone regions
      { region: "ATL", parent: null, defaultLanguageCodes: ["FRE"] },
      { region: "QUB", parent: null, defaultLanguageCodes: ["FRE"] },
    ],
    tacticNames: ["Display", "Demand Gen", "YouTube", "Social", "3P Tags"],
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Returns the template for a campaign type, or null if unknown. */
export function getTemplate(campaignType: string): CampaignTemplate | null {
  return CAMPAIGN_TEMPLATES[campaignType] ?? null;
}

export type RegionGroup = {
  /** null = top-level (no parent heading) */
  parent: string | null;
  children: RegionNode[];
};

/** Groups a flat region list into parent → children pairs for sidebar display. */
export function groupRegionsByParent(regions: RegionNode[]): RegionGroup[] {
  const order: (string | null)[] = [];
  const map = new Map<string | null, RegionNode[]>();

  for (const r of regions) {
    const key = r.parent;
    if (!map.has(key)) {
      order.push(key);
      map.set(key, []);
    }
    map.get(key)!.push(r);
  }

  return order.map((parent) => ({ parent, children: map.get(parent)! }));
}
