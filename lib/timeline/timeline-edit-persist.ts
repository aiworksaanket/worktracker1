import {
  newReportId,
  type ReportRegionBlock,
  type ReportRow,
  type TacticReport,
  type TimelineReport,
} from "@/lib/timeline";
import { isEvergreenTitle } from "@/lib/timeline/render-sections";
import { isRegularTacticSummaryTitle } from "@/lib/timeline/tactic-summary-persist";
import { isTacticSummaryTitle } from "@/lib/timeline/tactic-summary-template";

export type PersistedManualTactic = {
  persistKey: string;
  title: string;
  regions: {
    heading: string;
    dateLabel: string;
    rows: { nameplates: string; languages: string; date: string }[];
  }[];
};

export type TacticOrderKey =
  | { kind: "summary_regular" }
  | { kind: "summary_festive" }
  | { kind: "evergreen" }
  | { kind: "manual"; persistKey: string }
  | { kind: "generated"; title: string };

export function extractManualTactics(report: TimelineReport): PersistedManualTactic[] {
  const out: PersistedManualTactic[] = [];
  for (const tactic of report.tactics) {
    if (!tactic.manual) continue;
    const persistKey = tactic.persistKey?.trim() || newReportId("man");
    out.push({
      persistKey,
      title: tactic.title.trim(),
      regions: tactic.regions.map((region) => ({
        heading: region.heading,
        dateLabel: region.dateLabel,
        rows: region.rows.map((row) => ({
          nameplates: row.nameplates,
          languages: row.languages,
          date: row.date,
        })),
      })),
    });
  }
  return out;
}

export function extractTacticOrder(report: TimelineReport): TacticOrderKey[] {
  const keys: TacticOrderKey[] = [];
  const seenManual = new Set<string>();
  for (const tactic of report.tactics) {
    const key = orderKeyForTactic(tactic);
    if (key.kind === "manual") {
      if (seenManual.has(key.persistKey)) continue;
      seenManual.add(key.persistKey);
    }
    keys.push(key);
  }
  return keys;
}

export function orderKeyForTactic(tactic: TacticReport): TacticOrderKey {
  if (tactic.manual) {
    return {
      kind: "manual",
      persistKey: tactic.persistKey?.trim() || tactic.id,
    };
  }
  if (isTacticSummaryTitle(tactic.title)) {
    return isRegularTacticSummaryTitle(tactic.title)
      ? { kind: "summary_regular" }
      : { kind: "summary_festive" };
  }
  if (isEvergreenTitle(tactic.title)) return { kind: "evergreen" };
  return { kind: "generated", title: tactic.title };
}

export function manualTacticsToReports(
  manuals: PersistedManualTactic[]
): TacticReport[] {
  return manuals.map((manual) => ({
    id: newReportId("tac"),
    title: manual.title,
    manual: true,
    persistKey: manual.persistKey,
    regions: manual.regions.map(
      (region): ReportRegionBlock => ({
        id: newReportId("reg"),
        heading: region.heading,
        dateLabel: region.dateLabel,
        rows: region.rows.map(
          (row): ReportRow => ({
            id: newReportId("row"),
            kind: "item",
            nameplates: row.nameplates,
            languages: row.languages,
            date: row.date,
          })
        ),
      })
    ),
  }));
}

export function applySavedTacticOrder(
  generated: TacticReport[],
  manuals: TacticReport[],
  order: TacticOrderKey[] | null
): TacticReport[] {
  if (!order || order.length === 0) {
    return [...generated, ...manuals];
  }

  const pool = new Map<string, TacticReport>();
  for (const tactic of generated) {
    pool.set(stableOrderToken(orderKeyForTactic(tactic)), tactic);
  }
  for (const tactic of manuals) {
    pool.set(stableOrderToken(orderKeyForTactic(tactic)), tactic);
  }

  const out: TacticReport[] = [];
  const used = new Set<string>();
  for (const key of order) {
    const token = stableOrderToken(key);
    const tactic = pool.get(token);
    if (!tactic || used.has(token)) continue;
    out.push(tactic);
    used.add(token);
  }

  for (const tactic of generated) {
    const token = stableOrderToken(orderKeyForTactic(tactic));
    if (used.has(token)) continue;
    out.push(tactic);
    used.add(token);
  }
  for (const tactic of manuals) {
    const token = stableOrderToken(orderKeyForTactic(tactic));
    if (used.has(token)) continue;
    out.push(tactic);
    used.add(token);
  }
  return out;
}

export function stableOrderToken(key: TacticOrderKey): string {
  if (key.kind === "manual") return `manual:${key.persistKey}`;
  if (key.kind === "generated") return `generated:${key.title}`;
  return key.kind;
}

export function parsePersistedManualTactics(
  raw: unknown
): PersistedManualTactic[] {
  if (!Array.isArray(raw)) return [];
  const out: PersistedManualTactic[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const persistKey =
      typeof row.persistKey === "string"
        ? row.persistKey.trim()
        : typeof row.persist_key === "string"
          ? row.persist_key.trim()
          : "";
    const title = typeof row.title === "string" ? row.title.trim() : "";
    if (!persistKey || !title || !Array.isArray(row.regions)) continue;
    const regions: PersistedManualTactic["regions"] = [];
    for (const regionRaw of row.regions) {
      if (!regionRaw || typeof regionRaw !== "object") continue;
      const region = regionRaw as Record<string, unknown>;
      const heading = typeof region.heading === "string" ? region.heading : "";
      const dateLabel =
        typeof region.dateLabel === "string"
          ? region.dateLabel
          : typeof region.date_label === "string"
            ? region.date_label
            : "";
      const rows: PersistedManualTactic["regions"][number]["rows"] = [];
      if (Array.isArray(region.rows)) {
        for (const rowRaw of region.rows) {
          if (!rowRaw || typeof rowRaw !== "object") continue;
          const itemRow = rowRaw as Record<string, unknown>;
          rows.push({
            nameplates:
              typeof itemRow.nameplates === "string" ? itemRow.nameplates : "",
            languages:
              typeof itemRow.languages === "string" ? itemRow.languages : "",
            date: typeof itemRow.date === "string" ? itemRow.date : "",
          });
        }
      }
      regions.push({ heading, dateLabel, rows });
    }
    out.push({ persistKey, title, regions });
  }
  return out;
}

export function parsePersistedTacticOrder(raw: unknown): TacticOrderKey[] {
  if (!Array.isArray(raw)) return [];
  const out: TacticOrderKey[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const kind = row.kind;
    if (kind === "summary_regular" || kind === "summary_festive" || kind === "evergreen") {
      out.push({ kind });
      continue;
    }
    if (kind === "manual" && typeof row.persistKey === "string" && row.persistKey.trim()) {
      out.push({ kind: "manual", persistKey: row.persistKey.trim() });
      continue;
    }
    if (kind === "generated" && typeof row.title === "string" && row.title.trim()) {
      out.push({ kind: "generated", title: row.title.trim() });
    }
  }
  return out;
}
