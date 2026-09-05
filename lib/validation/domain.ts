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
