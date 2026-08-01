import { timelineSubregionSortRank } from "@/lib/timeline";
import type { TrackerPendingStatus } from "@/lib/tracker-pending-store";
import type { TrackerItem } from "@/types/database";

export type TrackerSaveStructureRef = {
  id: string;
  region: string;
  tacticName: string;
};

export type TrackerSaveSummaryItem = {
  id: string;
  label: string;
};

export type TrackerSaveSummaryTactic = {
  tacticName: string;
  items: TrackerSaveSummaryItem[];
};

export type TrackerSaveSummaryRegion = {
  region: string;
  tactics: TrackerSaveSummaryTactic[];
};

export type TrackerSaveSummaryTransition = {
  from: TrackerPendingStatus;
  to: TrackerPendingStatus;
  label: string;
  count: number;
  regions: TrackerSaveSummaryRegion[];
};

export type TrackerSaveSummary = {
  transitions: TrackerSaveSummaryTransition[];
  total: number;
};

const STATUS_LABEL: Record<TrackerPendingStatus, string> = {
  pending: "Pending",
  approval_pending: "Approval Pending",
  live: "Live",
};

const TACTIC_ORDER = ["Display", "Demand Gen", "Social", "YouTube", "3P Tags"];

const TRANSITION_RANK: Array<[TrackerPendingStatus, TrackerPendingStatus]> = [
  ["pending", "approval_pending"],
  ["pending", "live"],
  ["approval_pending", "live"],
  ["approval_pending", "pending"],
  ["live", "pending"],
  ["live", "approval_pending"],
];

function transitionKey(from: TrackerPendingStatus, to: TrackerPendingStatus) {
  return `${from}\0${to}`;
}

function transitionRank(from: TrackerPendingStatus, to: TrackerPendingStatus) {
  const i = TRANSITION_RANK.findIndex(([f, t]) => f === from && t === to);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

function tacticRank(name: string) {
  const i = TACTIC_ORDER.indexOf(name);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

export function formatTrackerStatusLabel(status: TrackerPendingStatus): string {
  return STATUS_LABEL[status];
}

/**
 * Build a hierarchical save preview: status transition → region → tactic → items.
 * Item bullets collapse to unique nameplates within each tactic group.
 */
export function buildTrackerSaveSummary(
  overrides: Map<string, TrackerPendingStatus>,
  allTrackerItems: TrackerItem[],
  structures: TrackerSaveStructureRef[],
  nameplateNames: Record<string, string>,
  languageCodes: Record<string, string>
): TrackerSaveSummary {
  const structureById = new Map(structures.map((s) => [s.id, s]));
  const itemById = new Map(allTrackerItems.map((item) => [item.id, item]));

  type Row = {
    id: string;
    from: TrackerPendingStatus;
    to: TrackerPendingStatus;
    region: string;
    tacticName: string;
    nameplateId: string;
    nameplateName: string;
    languageCode: string;
  };

  const rows: Row[] = [];
  for (const [id, to] of overrides) {
    const item = itemById.get(id);
    if (!item) continue;
    const structure = structureById.get(item.campaign_structure_id);
    if (!structure) continue;
    const from = item.status as TrackerPendingStatus;
    if (from === to) continue;
    rows.push({
      id,
      from,
      to,
      region: structure.region,
      tacticName: structure.tacticName,
      nameplateId: item.nameplate_id,
      nameplateName: nameplateNames[item.nameplate_id] ?? item.nameplate_id,
      languageCode: languageCodes[item.language_id] ?? item.language_id,
    });
  }

  const byTransition = new Map<string, Row[]>();
  for (const row of rows) {
    const key = transitionKey(row.from, row.to);
    if (!byTransition.has(key)) byTransition.set(key, []);
    byTransition.get(key)!.push(row);
  }

  const transitions = [...byTransition.entries()]
    .map(([key, transitionRows]) => {
      const [from, to] = key.split("\0") as [
        TrackerPendingStatus,
        TrackerPendingStatus,
      ];
      const byRegion = new Map<string, Row[]>();
      for (const row of transitionRows) {
        if (!byRegion.has(row.region)) byRegion.set(row.region, []);
        byRegion.get(row.region)!.push(row);
      }

      const regions = [...byRegion.entries()]
        .sort(
          ([a], [b]) =>
            timelineSubregionSortRank(a) - timelineSubregionSortRank(b) ||
            a.localeCompare(b)
        )
        .map(([region, regionRows]) => {
          const byTactic = new Map<string, Row[]>();
          for (const row of regionRows) {
            if (!byTactic.has(row.tacticName)) byTactic.set(row.tacticName, []);
            byTactic.get(row.tacticName)!.push(row);
          }

          const tactics = [...byTactic.entries()]
            .sort(
              ([a], [b]) => tacticRank(a) - tacticRank(b) || a.localeCompare(b)
            )
            .map(([tacticName, tacticRows]) => {
              // Collapse languages under the same nameplate for readable bullets.
              const nameplateOrder: string[] = [];
              const langsByNameplate = new Map<string, string[]>();
              const nameById = new Map<string, string>();
              for (const row of tacticRows) {
                if (!langsByNameplate.has(row.nameplateId)) {
                  langsByNameplate.set(row.nameplateId, []);
                  nameplateOrder.push(row.nameplateId);
                  nameById.set(row.nameplateId, row.nameplateName);
                }
                langsByNameplate.get(row.nameplateId)!.push(row.languageCode);
              }

              const items: TrackerSaveSummaryItem[] = nameplateOrder.map(
                (nameplateId) => {
                  const langs = [
                    ...new Set(langsByNameplate.get(nameplateId) ?? []),
                  ].sort((a, b) => a.localeCompare(b));
                  const name = nameById.get(nameplateId) ?? nameplateId;
                  return {
                    id: nameplateId,
                    label:
                      langs.length > 0 ? `${name} (${langs.join(", ")})` : name,
                  };
                }
              );

              return { tacticName, items };
            });

          return { region, tactics };
        });

      return {
        from,
        to,
        label: `${STATUS_LABEL[from]} → ${STATUS_LABEL[to]}`,
        count: transitionRows.length,
        regions,
      };
    })
    .sort(
      (a, b) =>
        transitionRank(a.from, a.to) - transitionRank(b.from, b.to) ||
        a.label.localeCompare(b.label)
    );

  return {
    transitions,
    total: rows.length,
  };
}
