import type { CampaignStatus } from "@/types/database";

import {
  err,
  ok,
  optionalTrimmed,
  requireDateKey,
  requireTrimmed,
  requireUuid,
  requireUuidList,
  type ValidateResult,
} from "@/lib/validation/primitives";

/** Tracker item statuses accepted by the product. */
export const TRACKER_ITEM_STATUSES = [
  "pending",
  "approval_pending",
  "live",
] as const;

export type TrackerItemStatus = (typeof TRACKER_ITEM_STATUSES)[number];

export const CAMPAIGN_STATUSES = ["active", "locked", "archived"] as const;

const LANGUAGE_CODE_RE = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;
const REGION_NAME_RE = /^[A-Z0-9][A-Z0-9 &_-]{0,63}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function requireCampaignStatus(
  raw: unknown
): ValidateResult<CampaignStatus> {
  if (
    typeof raw !== "string" ||
    !(CAMPAIGN_STATUSES as readonly string[]).includes(raw)
  ) {
    return err("Invalid campaign status.");
  }
  return ok(raw as CampaignStatus);
}

export function requireTrackerItemStatus(
  raw: unknown
): ValidateResult<TrackerItemStatus> {
  if (
    typeof raw !== "string" ||
    !(TRACKER_ITEM_STATUSES as readonly string[]).includes(raw)
  ) {
    return err("Invalid tracker status.");
  }
  return ok(raw as TrackerItemStatus);
}

/** Campaign / nameplate display name. */
export function requireEntityName(
  raw: unknown,
  label = "Name"
): ValidateResult<string> {
  const base = requireTrimmed(raw, label);
  if (!base.ok) return base;
  if (base.value.length > 200) {
    return err(`${label} must be 200 characters or fewer.`);
  }
  return ok(base.value);
}

/** Campaign type names are stored UPPERCASE. */
export function requireCampaignTypeName(raw: unknown): ValidateResult<string> {
  const base = requireTrimmed(raw, "Campaign type name");
  if (!base.ok) return base;
  const value = base.value.toUpperCase();
  if (value.length > 80) {
    return err("Campaign type name must be 80 characters or fewer.");
  }
  return ok(value);
}

export function requireLanguageCode(raw: unknown): ValidateResult<string> {
  const base = requireTrimmed(raw, "Language code");
  if (!base.ok) return base;
  const value = base.value.toUpperCase();
  if (!LANGUAGE_CODE_RE.test(value)) {
    return err(
      "Language code must be 1–32 characters (letters, numbers, _ or -)."
    );
  }
  return ok(value);
}

export function requireRegionName(raw: unknown): ValidateResult<string> {
  const base = requireTrimmed(raw, "Region");
  if (!base.ok) return base;
  const value = base.value.toUpperCase();
  if (!REGION_NAME_RE.test(value)) {
    return err("Invalid region name.");
  }
  return ok(value);
}

export function requireRegionNameList(
  raw: unknown,
  label = "Regions"
): ValidateResult<string[]> {
  if (!Array.isArray(raw)) return err(`Invalid ${label}.`);
  const out: string[] = [];
  for (const item of raw) {
    const parsed = requireRegionName(item);
    if (!parsed.ok) return parsed;
    out.push(parsed.value);
  }
  return ok(out);
}

export function requirePacingViewSlug(raw: unknown): ValidateResult<string> {
  const base = requireTrimmed(raw, "Pacing view");
  if (!base.ok) return base;
  if (!SLUG_RE.test(base.value) || base.value.length > 80) {
    return err("Invalid pacing view.");
  }
  return ok(base.value);
}

export function requireGoLiveDate(raw: unknown): ValidateResult<string> {
  return requireDateKey(raw, "Go-live date");
}

/** Optional audience / category text (empty → null). */
export function optionalShortText(
  raw: unknown,
  label: string,
  maxLen = 200
): ValidateResult<string | null> {
  if (raw === null || raw === undefined) return ok(null);
  if (typeof raw !== "string") return err(`Invalid ${label}.`);
  const value = raw.trim();
  if (!value) return ok(null);
  if (value.length > maxLen) {
    return err(`${label} must be ${maxLen} characters or fewer.`);
  }
  return ok(value);
}

/** Optional parent region: null/empty or a valid region name. */
export function optionalParentRegion(
  raw: unknown
): ValidateResult<string | null> {
  if (raw === null || raw === undefined || raw === "") return ok(null);
  return requireRegionName(raw);
}

export type GenerateNodeValidated = {
  region: string;
  tacticId: string;
  variant: string;
  languageIds: string[];
  nameplateIds: string[];
};

/** Validate one Builder generate node (IDs + region; empty nameplates filtered by caller). */
export function validateGenerateNode(
  raw: unknown
): ValidateResult<GenerateNodeValidated> {
  if (!raw || typeof raw !== "object") {
    return err("Invalid structure configuration.");
  }
  const node = raw as Record<string, unknown>;
  const region = requireRegionName(node.region);
  if (!region.ok) return region;
  const tacticId = requireUuid(node.tacticId, "tactic");
  if (!tacticId.ok) return tacticId;
  const languageIds = requireUuidList(node.languageIds ?? [], "language");
  if (!languageIds.ok) return languageIds;
  const nameplateIds = requireUuidList(node.nameplateIds ?? [], "nameplate");
  if (!nameplateIds.ok) return nameplateIds;

  const variantRaw = optionalTrimmed(node.variant) ?? "Regular";
  if (variantRaw.length > 80) {
    return err("Variant must be 80 characters or fewer.");
  }

  return ok({
    region: region.value,
    tacticId: tacticId.value,
    variant: variantRaw,
    languageIds: languageIds.value,
    nameplateIds: nameplateIds.value,
  });
}

export type TacticSummaryLineValidated = {
  heading: string;
  dateLabel: string;
};

const MAX_TACTIC_SUMMARY_LINES = 40;
const MAX_TACTIC_SUMMARY_DATE_LABEL = 300;

/** Regular / Festive Tactic Summary lines saved from Timeline Edit. */
export function requireTacticSummaryLines(
  raw: unknown
): ValidateResult<TacticSummaryLineValidated[]> {
  if (!Array.isArray(raw)) {
    return err("Invalid Tactic Summary lines.");
  }
  if (raw.length > MAX_TACTIC_SUMMARY_LINES) {
    return err(
      `Tactic Summary cannot have more than ${MAX_TACTIC_SUMMARY_LINES} lines.`
    );
  }
  const out: TacticSummaryLineValidated[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return err("Invalid Tactic Summary line.");
    }
    const row = item as Record<string, unknown>;
    const heading = requireEntityName(row.heading, "Tactic Summary line");
    if (!heading.ok) return heading;
    const dateRaw = row.dateLabel ?? row.date_label ?? "";
    if (typeof dateRaw !== "string") {
      return err("Invalid Tactic Summary date.");
    }
    const dateLabel = dateRaw.trim();
    if (dateLabel.length > MAX_TACTIC_SUMMARY_DATE_LABEL) {
      return err(
        `Tactic Summary date must be ${MAX_TACTIC_SUMMARY_DATE_LABEL} characters or fewer.`
      );
    }
    out.push({ heading: heading.value, dateLabel });
  }
  return ok(out);
}

const MAX_MANUAL_TIMELINE_TACTICS = 20;
const MAX_MANUAL_REGIONS = 40;
const MAX_MANUAL_ROWS = 80;
const MAX_TIMELINE_TITLE = 400;
const MAX_MANUAL_FIELD = 300;

export type ManualTimelineTacticValidated = {
  persistKey: string;
  title: string;
  regions: {
    heading: string;
    dateLabel: string;
    rows: { nameplates: string; languages: string; date: string }[];
  }[];
};

export type TacticOrderKeyValidated =
  | { kind: "summary_regular" }
  | { kind: "summary_festive" }
  | { kind: "evergreen" }
  | { kind: "manual"; persistKey: string }
  | { kind: "generated"; title: string };

function requireShortField(
  raw: unknown,
  label: string,
  allowEmpty = true
): ValidateResult<string> {
  if (typeof raw !== "string") return err(`Invalid ${label}.`);
  if (raw.length > MAX_MANUAL_FIELD) {
    return err(`${label} must be ${MAX_MANUAL_FIELD} characters or fewer.`);
  }
  if (!allowEmpty && !raw.trim()) return err(`${label} is required.`);
  return ok(raw);
}

export function requireManualTimelineTactics(
  raw: unknown
): ValidateResult<ManualTimelineTacticValidated[]> {
  if (!Array.isArray(raw)) return err("Invalid manual tactics.");
  if (raw.length > MAX_MANUAL_TIMELINE_TACTICS) {
    return err(
      `Cannot save more than ${MAX_MANUAL_TIMELINE_TACTICS} manual tactics.`
    );
  }
  const out: ManualTimelineTacticValidated[] = [];
  const keys = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return err("Invalid manual tactic.");
    }
    const row = item as Record<string, unknown>;
    const persistKey = requireTrimmed(row.persistKey, "Manual tactic id");
    if (!persistKey.ok) return persistKey;
    if (persistKey.value.length > 80) {
      return err("Manual tactic id is too long.");
    }
    if (keys.has(persistKey.value)) {
      return err("Duplicate manual tactic id.");
    }
    keys.add(persistKey.value);
    const title = requireTrimmed(row.title, "Manual tactic title");
    if (!title.ok) return title;
    if (title.value.length > MAX_TIMELINE_TITLE) {
      return err(
        `Manual tactic title must be ${MAX_TIMELINE_TITLE} characters or fewer.`
      );
    }
    if (!Array.isArray(row.regions) || row.regions.length > MAX_MANUAL_REGIONS) {
      return err("Invalid manual tactic regions.");
    }
    const regions: ManualTimelineTacticValidated["regions"] = [];
    for (const regionRaw of row.regions) {
      if (!regionRaw || typeof regionRaw !== "object") {
        return err("Invalid manual tactic region.");
      }
      const region = regionRaw as Record<string, unknown>;
      const heading = requireShortField(region.heading, "Region heading");
      if (!heading.ok) return heading;
      const dateLabel = requireShortField(
        region.dateLabel ?? region.date_label ?? "",
        "Region date"
      );
      if (!dateLabel.ok) return dateLabel;
      const rowsRaw = Array.isArray(region.rows) ? region.rows : [];
      if (rowsRaw.length > MAX_MANUAL_ROWS) {
        return err("Too many rows on a manual tactic.");
      }
      const rows: ManualTimelineTacticValidated["regions"][number]["rows"] = [];
      for (const itemRow of rowsRaw) {
        if (!itemRow || typeof itemRow !== "object") {
          return err("Invalid manual tactic row.");
        }
        const rec = itemRow as Record<string, unknown>;
        const nameplates = requireShortField(rec.nameplates ?? "", "Nameplates");
        if (!nameplates.ok) return nameplates;
        const languages = requireShortField(rec.languages ?? "", "Languages");
        if (!languages.ok) return languages;
        const date = requireShortField(rec.date ?? "", "Date");
        if (!date.ok) return date;
        rows.push({
          nameplates: nameplates.value,
          languages: languages.value,
          date: date.value,
        });
      }
      regions.push({
        heading: heading.value,
        dateLabel: dateLabel.value,
        rows,
      });
    }
    out.push({
      persistKey: persistKey.value,
      title: title.value,
      regions,
    });
  }
  return ok(out);
}

export function requireTacticOrderKeys(
  raw: unknown
): ValidateResult<TacticOrderKeyValidated[]> {
  if (!Array.isArray(raw)) return err("Invalid tactic order.");
  if (raw.length > 80) return err("Tactic order is too long.");
  const out: TacticOrderKeyValidated[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") return err("Invalid tactic order.");
    const row = item as Record<string, unknown>;
    if (
      row.kind === "summary_regular" ||
      row.kind === "summary_festive" ||
      row.kind === "evergreen"
    ) {
      out.push({ kind: row.kind });
      continue;
    }
    if (row.kind === "manual") {
      const persistKey = requireTrimmed(row.persistKey, "Manual tactic id");
      if (!persistKey.ok) return persistKey;
      out.push({ kind: "manual", persistKey: persistKey.value });
      continue;
    }
    if (row.kind === "generated") {
      const title = requireTrimmed(row.title, "Tactic title");
      if (!title.ok) return title;
      if (title.value.length > MAX_TIMELINE_TITLE) {
        return err("Tactic title is too long.");
      }
      out.push({ kind: "generated", title: title.value });
      continue;
    }
    return err("Invalid tactic order.");
  }
  return ok(out);
}
