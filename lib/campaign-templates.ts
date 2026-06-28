/**
 * In-code campaign-type templates — FALLBACK ONLY.
 *
 * The database is the source of truth for campaign-type templates
 * (`campaign_type_regions` + `campaign_type_region_languages`). These in-code
 * definitions are a temporary fallback used by `lib/templates.ts` only when a
 * campaign type has no region rows in the database. Currently this applies to
 * "P&S", which has not yet been seeded into the DB. Once every type is
 * configured in the database, this fallback (and the per-type region data
 * below) will be removed.
 *
 * Each template defines:
 *  - A region/sub-region hierarchy (sub-regions stored as region_name in DB)
 *  - Default language codes pre-selected per region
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
  /**
   * P&S fallback — matches the live campaign data (CEN/PAC/PRA regions).
   * Now seeded in the DB; this fallback is kept for resilience only and will be
   * removed once the P&S migration is confirmed stable (task p2f).
   */
  "P&S": {
    displayName: "P&S",
    regions: [
      { region: "CEN", parent: null, defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN"] },
      { region: "PAC", parent: null, defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN"] },
      { region: "PRA", parent: null, defaultLanguageCodes: ["CHS", "CHT", "FIL", "HIN", "PUN"] },
    ],
    tacticNames: ["Display", "Demand Gen", "YouTube", "Social"],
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

/**
 * Global display order for the shared tactic library. Tactics apply to every
 * campaign type, so ordering is a global UI preference, not per-type template
 * data. Tactics not listed here are appended in their incoming order.
 */
export const TACTIC_DISPLAY_ORDER = [
  "Display",
  "Demand Gen",
  "YouTube",
  "Social",
  "3P Tags",
] as const;

/** Returns tactics ordered by `TACTIC_DISPLAY_ORDER`; unknowns appended stably. */
export function orderTactics<T extends { name: string }>(tactics: T[]): T[] {
  const index = new Map<string, number>(
    TACTIC_DISPLAY_ORDER.map((name, i) => [name, i])
  );
  return [...tactics].sort(
    (a, b) => (index.get(a.name) ?? 999) - (index.get(b.name) ?? 999)
  );
}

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
