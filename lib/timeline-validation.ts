/**
 * Campaign Timeline – Validation Engine (Phase 2).
 *
 * Pure utility: no React, no Supabase. Returns a flat list of ValidationIssue
 * objects that TimelineWorkspace renders in the Validation Panel.
 *
 * Every fix function has signature `(draft: TimelineReport) => void` so the
 * workspace can apply it via `mutate(issue.fix)` without this module ever
 * touching React state.
 *
 * Validators covered
 * ──────────────────
 * Row-level (every timeline item row)
 *   • Missing language / date
 *   • Invalid language / nameplate (vs. library)
 *   • Missing weekday in date
 *   • Incorrect weekday in date
 *   • Duplicate language within a row
 *   • Duplicate nameplate across rows in the same region
 *   • Extra / inconsistent spacing
 *   • Duplicate rows (identical content)
 *
 * Region-level (region header dateLabel)
 *   • Invalid / missing weekday in "Jun 12 (Fri) onwards"
 *   • Invalid / missing weekday in "Fully live by Jun 25 (Thu)"
 *
 * Tactic Summary lines (Regular and Festive; empty status text is skipped)
 *   • Date / weekday match (including "All Regions - Sep 4 (Thurs)")
 *   • Extra / missing spaces
 *   • Heading and "All Regions" spelling
 */

import { CAMPAIGN_TZ, formatDate, isAllLangLanguages } from "./timeline";
import type { TimelineReport } from "./timeline";
import { isRegularTacticSummaryTitle } from "@/lib/timeline/tactic-summary-persist";
import {
  KNOWN_TACTIC_SUMMARY_HEADINGS,
  TACTIC_SUMMARY_ALL_REGIONS,
  isTacticSummaryTitle,
} from "@/lib/timeline/tactic-summary-template";

/** Rows merged by went-live date embed "Nameplate (langs)" segments in nameplates. */
function isDateGroupedRow(row: { nameplates: string; languages: string }): boolean {
  return !row.languages.trim() && /\([^)]+\)/.test(row.nameplates);
}

function splitDateGroupedSegments(nameplates: string): string[] {
  const segments: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of nameplates) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (ch === "," && depth === 0) {
      if (current.trim()) segments.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  if (current.trim()) segments.push(current.trim());
  return segments;
}

function nameplateFromSegment(segment: string): string {
  const idx = segment.lastIndexOf(" (");
  return idx >= 0 ? segment.slice(0, idx).trim() : segment.trim();
}

function languagesFromSegment(segment: string): string {
  const idx = segment.lastIndexOf(" (");
  if (idx < 0) return "";
  const inner = segment.slice(idx + 2);
  return inner.endsWith(")") ? inner.slice(0, -1).trim() : inner.trim();
}

function rowNameplateTokens(row: { nameplates: string; languages: string }): string[] {
  if (isDateGroupedRow(row)) {
    return splitDateGroupedSegments(row.nameplates).flatMap((seg) =>
      nameplateFromSegment(seg)
        .split(/&+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  return row.nameplates
    .split(/[,&]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ─── Public types ─────────────────────────────────────────────────────────────

export type ValidationIssueType =
  | "missing_language"
  | "missing_date"
  | "missing_weekday"
  | "weekday_mismatch"
  | "duplicate_language"
  | "duplicate_nameplate"
  | "invalid_language"
  | "invalid_nameplate"
  | "invalid_date"
  | "invalid_region_date"
  | "invalid_region"
  | "invalid_sub_region"
  | "extra_space"
  | "duplicate_entry"
  | "spelling";

export type ValidationLocation = {
  tacticIndex: number;
  regionIndex: number;
  rowIndex?: number;
  field?: "nameplates" | "languages" | "date" | "heading" | "dateLabel" | "title";
};

/**
 * Human-readable context shown in the Validation Panel below the short message.
 * Makes it trivial to find the offending value without scrolling the report.
 */
export type ValidationContext = {
  /** Short tactic label, e.g. "Offer Display Banners". */
  tactic: string;
  /** Region heading, e.g. "PAC (VTDA & BCITDA)". */
  region: string;
  /** Nameplate(s) of the affected row when applicable, e.g. "TacomaGas". */
  row?: string;
  /** Field label, e.g. "Language", "Date", "Weekday". */
  fieldLabel: string;
  /** The incorrect current value. */
  currentValue: string;
  /** The correct / expected value when known. */
  expectedValue?: string;
};

export type ValidationIssue = {
  /** Stable id for React keys. */
  id: string;
  type: ValidationIssueType;
  severity: "error" | "warning";
  /** One-liner summary shown as the issue headline. */
  message: string;
  location: ValidationLocation;
  /** Detailed breakdown shown in the panel card. */
  context?: ValidationContext;
  /** DOM element id (`row-{id}` or `region-{id}`) to scroll to. */
  elementId?: string;
  /** For weekday_mismatch / missing_weekday: the corrected date string. */
  suggestion?: string;
  /** Applies the auto-fix to a cloned draft report. Never called directly. */
  fix?: (draft: TimelineReport) => void;
};

// ─── Month / weekday maps ─────────────────────────────────────────────────────

const MONTH_ABBRS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const MONTH_MAP: Record<string, number> = Object.fromEntries(
  MONTH_ABBRS.map((m, i) => [m.toLowerCase(), i])
);

// ─── Date helpers ─────────────────────────────────────────────────────────────

/**
 * Parse "Jun 12 (Fri)" or "Jun 12" into components.
 * Returns null if the string doesn't match a recognisable date format.
 */
export function parseDateStr(
  raw: string
): { month: number; day: number; weekday: string | null } | null {
  const m = raw
    .trim()
    .match(/^([A-Za-z]{3,9})\s+(\d{1,2})(?:\s*\(([A-Za-z]{3,5})\))?/);
  if (!m) return null;
  const monthKey = m[1].slice(0, 3).toLowerCase();
  const month = MONTH_MAP[monthKey];
  const day = parseInt(m[2], 10);
  if (month === undefined || isNaN(day) || day < 1 || day > 31) return null;
  const weekday = m[3]
    ? m[3].charAt(0).toUpperCase() + m[3].slice(1).toLowerCase()
    : null;
  return { month, day, weekday };
}

/**
 * Extract the date substring from a region dateLabel:
 *  "Jun 12 (Fri) onwards"   → "Jun 12 (Fri)"
 *  "Fully live by Jun 25"   → "Jun 25"
 *  "Jun 12 (Fri)"           → "Jun 12 (Fri)"
 * Returns null when the label is empty or doesn't contain a parseable date.
 */
function isStructuredRegionDateLabel(label: string): boolean {
  return (
    /Fully\s+Live\s+by/i.test(label) ||
    /Live\s+from/i.test(label) ||
    /\bonwards\b/i.test(label)
  );
}

function extractDateFromLabel(label: string): string | null {
  if (!label.trim()) return null;
  const flb = label.match(/Fully\s+Live\s+by\s+(.+)/i);
  if (flb) return flb[1].trim();
  const liveFrom = label.match(/Live\s+from\s+(.+)/i);
  if (liveFrom) return liveFrom[1].trim();
  const onwards = label.match(/^(.+?)\s+onwards\b/i);
  if (onwards) return onwards[1].trim();
  return label.trim();
}

/**
 * Given a month (0-indexed) and day, return the correct 3-letter weekday
 * abbreviation in Eastern Canada time for the year closest to `generatedAt`.
 */
function getActualWeekday(
  month: number,
  day: number,
  generatedAt: string
): string | null {
  const refDate = new Date(generatedAt);
  const refYear = isNaN(refDate.getTime())
    ? new Date().getFullYear()
    : refDate.getFullYear();

  let bestYear = refYear;
  let bestDiff = Infinity;
  for (const year of [refYear, refYear + 1, refYear - 1]) {
    const d = new Date(Date.UTC(year, month, day, 12, 0, 0));
    if (d.getUTCMonth() !== month || d.getUTCDate() !== day) continue;
    const diff = Math.abs(d.getTime() - refDate.getTime());
    if (diff < bestDiff) { bestDiff = diff; bestYear = year; }
  }

  const d = new Date(Date.UTC(bestYear, month, day, 12, 0, 0));
  if (d.getUTCMonth() !== month || d.getUTCDate() !== day) return null;
  return d.toLocaleDateString("en-US", { weekday: "short", timeZone: CAMPAIGN_TZ });
}

/** Return true when month/day is an impossible calendar date (e.g. Jun 31). */
function isImpossibleDate(month: number, day: number, generatedAt: string): boolean {
  const ref = new Date(generatedAt);
  const year = isNaN(ref.getTime()) ? new Date().getFullYear() : ref.getFullYear();
  // Try all candidate years; if none can host this month/day, it's impossible.
  for (const y of [year, year + 1, year - 1]) {
    const d = new Date(Date.UTC(y, month, day, 12, 0, 0));
    if (d.getUTCMonth() === month && d.getUTCDate() === day) return false;
  }
  return true;
}

/** Build the canonical "Jun 12 (Fri)" date string for a given month/day. */
function buildCorrectedDate(month: number, day: number, generatedAt: string): string {
  const ref = new Date(generatedAt);
  const refYear = isNaN(ref.getTime()) ? new Date().getFullYear() : ref.getFullYear();
  let bestYear = refYear;
  let bestDiff = Infinity;
  for (const y of [refYear, refYear + 1, refYear - 1]) {
    const d = new Date(Date.UTC(y, month, day, 12, 0, 0));
    if (d.getUTCMonth() !== month) continue;
    const diff = Math.abs(d.getTime() - ref.getTime());
    if (diff < bestDiff) { bestDiff = diff; bestYear = y; }
  }
  const mm = String(month + 1).padStart(2, "0");
  const dd = String(day).padStart(2, "0");
  return formatDate(`${bestYear}-${mm}-${dd}`);
}

/**
 * Extract a short tactic label from a full title string.
 * "[TDA] Toyota - Campaign - TacticLabel - Regular MC Assets In-market Status:"
 * → "TacticLabel"
 */
function extractTacticLabel(fullTitle: string): string {
  const suffix = " - Regular MC Assets In-market Status:";
  const s = fullTitle.endsWith(suffix) ? fullTitle.slice(0, -suffix.length) : fullTitle;
  const idx = s.lastIndexOf(" - ");
  return idx >= 0 ? s.slice(idx + 3) : s;
}

/**
 * Parse a region block heading like "PAC (VTDA & BCITDA)" into its parts.
 * Returns { parent: "PAC", subRegions: ["VTDA", "BCITDA"] }.
 * For a plain heading like "ATL", returns { parent: "ATL", subRegions: [] }.
 */
function parseHeading(heading: string): { parent: string; subRegions: string[] } {
  const m = heading.trim().match(/^([^(]+?)(?:\s*\(([^)]+)\))?\s*$/);
  if (!m) return { parent: heading.trim(), subRegions: [] };
  const parent = m[1].trim();
  const subRegions = m[2]
    ? m[2].split(/[,&]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  return { parent, subRegions };
}

/**
 * Find the closest valid region name for an invalid value.
 * Strategy: prefer an exact case-insensitive match, then a prefix match,
 * then the shortest valid name that contains the invalid name as a substring.
 * Returns null if no reasonable match is found.
 */
function editDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const rows = s.length + 1;
  const cols = t.length + 1;
  const dp: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let i = 0; i < rows; i++) dp[i][0] = i;
  for (let j = 0; j < cols; j++) dp[0][j] = j;
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      dp[i][j] =
        s[i - 1] === t[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
    }
  }
  return dp[s.length][t.length];
}

function suggestKnownLabel(
  invalid: string,
  known: readonly string[],
  maxDistance = 4
): string | null {
  const trimmed = invalid.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  for (const value of known) {
    if (value.toLowerCase() === lower) return value;
  }
  let best: string | null = null;
  let bestDistance = maxDistance + 1;
  for (const value of known) {
    const distance = editDistance(trimmed, value);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = value;
    }
  }
  return bestDistance <= maxDistance ? best : null;
}

function normalizeSummarySpacing(value: string): string {
  return value
    .replace(/\s{2,}/g, " ")
    .replace(/\s,/g, ",")
    .replace(/\s*-\s*/g, " - ")
    .trim();
}

function splitSummaryDateLabel(label: string): {
  prefix: string | null;
  datePart: string | null;
  malformedDash: boolean;
} {
  const raw = label;
  const structured = extractDateFromLabel(raw.trim());
  if (structured && isStructuredRegionDateLabel(raw) && parseDateStr(structured)) {
    return { prefix: null, datePart: structured, malformedDash: false };
  }

  const loose = raw.match(/^(.*?)(\s*-\s*)(.+)$/);
  if (loose) {
    const prefix = loose[1];
    const datePart = loose[3];
    const dash = loose[2];
    if (parseDateStr(datePart.trim())) {
      return {
        prefix,
        datePart: datePart.trim(),
        malformedDash: dash !== " - ",
      };
    }
  }

  if (parseDateStr(raw.trim())) {
    return { prefix: null, datePart: raw.trim(), malformedDash: false };
  }

  return {
    prefix: null,
    datePart: structured && parseDateStr(structured) ? structured : null,
    malformedDash: false,
  };
}

function suggestRegion(invalid: string, validRegions: Set<string>): string | null {
  const lower = invalid.toLowerCase();
  // 1. Case-insensitive exact match
  for (const v of validRegions) {
    if (v.toLowerCase() === lower) return v;
  }
  // 2. Valid region starts with the invalid name (e.g. "PA" → "PAC")
  const prefixMatches: string[] = [];
  for (const v of validRegions) {
    if (v.toLowerCase().startsWith(lower)) prefixMatches.push(v);
  }
  if (prefixMatches.length > 0) return prefixMatches.sort((a, b) => a.length - b.length)[0];
  // 3. Invalid name starts with a valid region (e.g. "PACX" → "PAC")
  const revMatches: string[] = [];
  for (const v of validRegions) {
    if (lower.startsWith(v.toLowerCase())) revMatches.push(v);
  }
  if (revMatches.length > 0) return revMatches.sort((a, b) => b.length - a.length)[0];
  return null;
}

// ─── Main validator ───────────────────────────────────────────────────────────

export type LibrarySet = {
  /** Language codes as stored in DB (already upper-cased), e.g. Set{"CHS","CHT","FIL"} */
  validLanguageCodes: Set<string>;
  /** Nameplate names as stored in DB, e.g. Set{"TacomaGas","RAV4PlugHyb"} */
  validNameplateNames: Set<string>;
  /** Region names as stored in DB (e.g. Set{"PAC","CEN","ATL","VTDA","BCITDA","OTDA"}). */
  validRegionNames: Set<string>;
};

function validateTacticSummaryTactic(
  tactic: TimelineReport["tactics"][number],
  ti: number,
  generatedAt: string,
  validRegionNames: Set<string>,
  add: (issue: Omit<ValidationIssue, "id">) => void
) {
  const tacticLabel = isRegularTacticSummaryTitle(tactic.title)
    ? "Regular Tactic Summary"
    : "Festive Tactic Summary";

  for (let ri = 0; ri < tactic.regions.length; ri++) {
    const block = tactic.regions[ri];
    const regionElId = `region-${block.id}`;
    const heading = block.heading;
    const dateLabel = block.dateLabel;

    if (heading !== normalizeSummarySpacing(heading) && heading.trim()) {
      const fixed = normalizeSummarySpacing(heading);
      add({
        type: "extra_space",
        severity: "warning",
        message: `Extra or missing space in Tactic Summary heading`,
        location: { tacticIndex: ti, regionIndex: ri, field: "heading" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Formatting",
          currentValue: heading,
          expectedValue: fixed,
        },
        elementId: regionElId,
        suggestion: fixed,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].heading = fixed;
        },
      });
    }

    if (heading.trim()) {
      const headingSuggestion = suggestKnownLabel(
        heading,
        KNOWN_TACTIC_SUMMARY_HEADINGS
      );
      if (
        headingSuggestion &&
        heading.trim() !== headingSuggestion &&
        normalizeSummarySpacing(heading) !== headingSuggestion
      ) {
        add({
          type: "spelling",
          severity: "warning",
          message: `Check Tactic Summary heading spelling`,
          location: { tacticIndex: ti, regionIndex: ri, field: "heading" },
          context: {
            tactic: tacticLabel,
            region: heading.trim(),
            fieldLabel: "Heading",
            currentValue: heading.trim(),
            expectedValue: headingSuggestion,
          },
          elementId: regionElId,
          suggestion: headingSuggestion,
          fix: (draft) => {
            draft.tactics[ti].regions[ri].heading = headingSuggestion;
          },
        });
      }
    }

    if (!dateLabel.trim()) continue;

    if (dateLabel !== normalizeSummarySpacing(dateLabel)) {
      const fixed = normalizeSummarySpacing(dateLabel);
      add({
        type: "extra_space",
        severity: "warning",
        message: `Extra or missing space in Tactic Summary date`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Formatting",
          currentValue: dateLabel,
          expectedValue: fixed,
        },
        elementId: regionElId,
        suggestion: fixed,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].dateLabel = fixed;
        },
      });
    }

    const split = splitSummaryDateLabel(dateLabel);
    if (split.prefix !== null) {
      const prefixTrim = split.prefix.trim();
      const allRegionsMatch = suggestKnownLabel(
        prefixTrim,
        [TACTIC_SUMMARY_ALL_REGIONS],
        3
      );
      if (
        allRegionsMatch === TACTIC_SUMMARY_ALL_REGIONS &&
        prefixTrim !== TACTIC_SUMMARY_ALL_REGIONS
      ) {
        const fixedDate = split.datePart
          ? canonicalizeSummaryDate(split.datePart, generatedAt) ??
            normalizeSummarySpacing(split.datePart)
          : "";
        const fixed = fixedDate
          ? `${TACTIC_SUMMARY_ALL_REGIONS} - ${fixedDate}`
          : TACTIC_SUMMARY_ALL_REGIONS;
        add({
          type: "spelling",
          severity: "warning",
          message: `Check "All Regions" spelling`,
          location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
          context: {
            tactic: tacticLabel,
            region: heading.trim() || "Summary line",
            fieldLabel: "Scope",
            currentValue: prefixTrim,
            expectedValue: TACTIC_SUMMARY_ALL_REGIONS,
          },
          elementId: regionElId,
          suggestion: fixed,
          fix: (draft) => {
            draft.tactics[ti].regions[ri].dateLabel = fixed;
          },
        });
      } else if (
        prefixTrim &&
        validRegionNames.size > 0 &&
        !validRegionNames.has(prefixTrim) &&
        allRegionsMatch !== TACTIC_SUMMARY_ALL_REGIONS
      ) {
        const regionSuggestion = suggestRegion(prefixTrim, validRegionNames);
        if (regionSuggestion && regionSuggestion !== prefixTrim) {
          const rest = split.datePart
            ? canonicalizeSummaryDate(split.datePart, generatedAt) ??
              normalizeSummarySpacing(split.datePart)
            : "";
          const fixed = rest ? `${regionSuggestion} - ${rest}` : regionSuggestion;
          add({
            type: "spelling",
            severity: "warning",
            message: `Check region spelling in Tactic Summary`,
            location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
            context: {
              tactic: tacticLabel,
              region: heading.trim() || "Summary line",
              fieldLabel: "Region",
              currentValue: prefixTrim,
              expectedValue: regionSuggestion,
            },
            elementId: regionElId,
            suggestion: fixed,
            fix: (draft) => {
              draft.tactics[ti].regions[ri].dateLabel = fixed;
            },
          });
        }
      }
    }

    const dateStr = split.datePart;
    if (!dateStr) {
      add({
        type: "invalid_date",
        severity: "error",
        message: `Unrecognised Tactic Summary date format`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Date",
          currentValue: dateLabel,
          expectedValue: "All Regions - Mon DD (Weekday)",
        },
        elementId: regionElId,
      });
      continue;
    }

    const parsed = parseDateStr(dateStr);
    if (!parsed) {
      add({
        type: "invalid_date",
        severity: "error",
        message: `Unrecognised Tactic Summary date format`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Date",
          currentValue: dateStr,
          expectedValue: "Mon DD (Weekday)",
        },
        elementId: regionElId,
      });
      continue;
    }

    if (isImpossibleDate(parsed.month, parsed.day, generatedAt)) {
      add({
        type: "invalid_date",
        severity: "error",
        message: `Impossible date in Tactic Summary`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Date",
          currentValue: dateStr,
        },
        elementId: regionElId,
      });
      continue;
    }

    const canonicalDate = buildCorrectedDate(parsed.month, parsed.day, generatedAt);
    const prefixForFix =
      split.prefix !== null &&
      suggestKnownLabel(split.prefix.trim(), [TACTIC_SUMMARY_ALL_REGIONS], 3) ===
        TACTIC_SUMMARY_ALL_REGIONS
        ? TACTIC_SUMMARY_ALL_REGIONS
        : split.prefix !== null
          ? normalizeSummarySpacing(split.prefix)
          : null;
    const rebuilt = prefixForFix
      ? `${prefixForFix} - ${canonicalDate}`
      : canonicalDate;

    if (!parsed.weekday) {
      add({
        type: "missing_weekday",
        severity: "error",
        message: `Missing weekday in Tactic Summary date`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Date",
          currentValue: dateStr,
          expectedValue: canonicalDate,
        },
        elementId: regionElId,
        suggestion: rebuilt,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].dateLabel = rebuilt;
        },
      });
      continue;
    }

    const actual = getActualWeekday(parsed.month, parsed.day, generatedAt);
    if (actual && actual.slice(0, 3) !== parsed.weekday.slice(0, 3)) {
      add({
        type: "weekday_mismatch",
        severity: "error",
        message: `Incorrect weekday in Tactic Summary — should be (${actual === "Thu" ? "Thurs" : actual})`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Weekday",
          currentValue: dateStr,
          expectedValue: canonicalDate,
        },
        elementId: regionElId,
        suggestion: rebuilt,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].dateLabel = rebuilt;
        },
      });
      continue;
    }

    const dateLooksCanonical = normalizeSummarySpacing(dateStr) === canonicalDate;
    if (!dateLooksCanonical) {
      add({
        type: "spelling",
        severity: "warning",
        message: `Use the standard Tactic Summary date spelling`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Date",
          currentValue: dateStr,
          expectedValue: canonicalDate,
        },
        elementId: regionElId,
        suggestion: rebuilt,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].dateLabel = rebuilt;
        },
      });
    } else if (split.malformedDash && prefixForFix) {
      add({
        type: "extra_space",
        severity: "warning",
        message: `Use a single space around the dash in Tactic Summary`,
        location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
        context: {
          tactic: tacticLabel,
          region: heading.trim() || "Summary line",
          fieldLabel: "Formatting",
          currentValue: dateLabel,
          expectedValue: rebuilt,
        },
        elementId: regionElId,
        suggestion: rebuilt,
        fix: (draft) => {
          draft.tactics[ti].regions[ri].dateLabel = rebuilt;
        },
      });
    }
  }
}

function canonicalizeSummaryDate(
  dateStr: string,
  generatedAt: string
): string | null {
  const parsed = parseDateStr(dateStr);
  if (!parsed || isImpossibleDate(parsed.month, parsed.day, generatedAt)) {
    return null;
  }
  return buildCorrectedDate(parsed.month, parsed.day, generatedAt);
}

/**
 * Scan the in-memory report and return all validation issues.
 *
 * @param report     The current TimelineReport being edited.
 * @param generatedAt ISO timestamp for year-inference in weekday checks.
 * @param libraries  Sets of valid language codes and nameplate names from the DB.
 */
export function validateReport(
  report: TimelineReport,
  generatedAt: string,
  libraries: LibrarySet
): ValidationIssue[] {
  const { validLanguageCodes, validNameplateNames, validRegionNames } = libraries;
  const issues: ValidationIssue[] = [];
  let seq = 0;

  function add(issue: Omit<ValidationIssue, "id">) {
    seq += 1;
    issues.push({ ...issue, id: `v${seq}` });
  }

  for (let ti = 0; ti < report.tactics.length; ti++) {
    const tactic = report.tactics[ti];
    if (isTacticSummaryTitle(tactic.title)) {
      validateTacticSummaryTactic(tactic, ti, generatedAt, validRegionNames, add);
      continue;
    }

    const tacticLabel = extractTacticLabel(tactic.title);

    for (let ri = 0; ri < tactic.regions.length; ri++) {
      const block = tactic.regions[ri];
      const regionLabel = block.heading;
      const regionElId = `region-${block.id}`;

      // ─── Region-level: validate dateLabel ──────────────────────────────────
      // Only structured generated labels ("Live from", "Fully live by", "onwards").
      // Free-form editor text is allowed without weekday errors.
      if (block.dateLabel.trim() && isStructuredRegionDateLabel(block.dateLabel)) {
        const dateStr = extractDateFromLabel(block.dateLabel);
        if (dateStr) {
          const parsed = parseDateStr(dateStr);
          if (!parsed) {
            // Unrecognisable date format in the header
            add({
              type: "invalid_region_date",
              severity: "warning",
              message: `Region header has unrecognised date format`,
              location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
              context: {
                tactic: tacticLabel,
                region: regionLabel,
                fieldLabel: "Region Header",
                currentValue: block.dateLabel,
              },
              elementId: regionElId,
            });
          } else {
            if (isImpossibleDate(parsed.month, parsed.day, generatedAt)) {
              add({
                type: "invalid_region_date",
                severity: "warning",
                message: `Region header has an impossible date`,
                location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
                context: {
                  tactic: tacticLabel,
                  region: regionLabel,
                  fieldLabel: "Region Header",
                  currentValue: block.dateLabel,
                },
                elementId: regionElId,
              });
            } else if (!parsed.weekday) {
              // Missing weekday in region date
              const suggestion = buildCorrectedDate(parsed.month, parsed.day, generatedAt);
              const fixed = block.dateLabel.replace(dateStr, suggestion);
              add({
                type: "missing_weekday",
                severity: "warning",
                message: `Missing weekday in region header date`,
                location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
                context: {
                  tactic: tacticLabel,
                  region: regionLabel,
                  fieldLabel: "Region Header",
                  currentValue: dateStr,
                  expectedValue: suggestion,
                },
                elementId: regionElId,
                suggestion: fixed,
                fix: (draft) => {
                  draft.tactics[ti].regions[ri].dateLabel = fixed;
                },
              });
            } else {
              // Weekday present — check it's correct
              const actual = getActualWeekday(parsed.month, parsed.day, generatedAt);
              if (actual && actual.slice(0, 3) !== parsed.weekday.slice(0, 3)) {
                const suggestion = buildCorrectedDate(parsed.month, parsed.day, generatedAt);
                const fixed = block.dateLabel.replace(dateStr, suggestion);
                add({
                  type: "invalid_region_date",
                  severity: "warning",
                  message: `Incorrect weekday in region header`,
                  location: { tacticIndex: ti, regionIndex: ri, field: "dateLabel" },
                  context: {
                    tactic: tacticLabel,
                    region: regionLabel,
                    fieldLabel: "Region Header",
                    currentValue: dateStr,
                    expectedValue: suggestion,
                  },
                  elementId: regionElId,
                  suggestion: fixed,
                  fix: (draft) => {
                    draft.tactics[ti].regions[ri].dateLabel = fixed;
                  },
                });
              }
            }
          }
        }
      }

      // ─── Region heading validation ────────────────────────────────────────
      // Only run when the library contains region data (opt-in).
      if (validRegionNames.size > 0 && block.heading.trim()) {
        const { parent, subRegions } = parseHeading(block.heading);
        const headingLooksLikeRegion =
          validRegionNames.has(parent) ||
          subRegions.some((sub) => validRegionNames.has(sub));
        if (!headingLooksLikeRegion) {
          // Manual labels such as "All Regions" or "New Tactic" are not regions.
        } else if (parent && !validRegionNames.has(parent)) {
          const suggestion = suggestRegion(parent, validRegionNames);
          add({
            type: "invalid_region",
            severity: "warning",
            message: `Invalid region "${parent}"`,
            location: { tacticIndex: ti, regionIndex: ri, field: "heading" },
            context: {
              tactic: tacticLabel,
              region: regionLabel,
              fieldLabel: "Region",
              currentValue: parent,
              expectedValue: suggestion ?? undefined,
            },
            elementId: regionElId,
          });
        }
        // Validate each sub-region name
        for (const sub of headingLooksLikeRegion ? subRegions : []) {
          if (!validRegionNames.has(sub)) {
            const suggestion = suggestRegion(sub, validRegionNames);
            add({
              type: "invalid_sub_region",
              severity: "warning",
              message: `Invalid sub-region "${sub}"`,
              location: { tacticIndex: ti, regionIndex: ri, field: "heading" },
              context: {
                tactic: tacticLabel,
                region: regionLabel,
                fieldLabel: "Sub Region",
                currentValue: sub,
                expectedValue: suggestion ?? undefined,
              },
              elementId: regionElId,
            });
          }
        }
      }

      // ─── Duplicate entry detection ────────────────────────────────────────
      const seenSigs = new Map<string, number>();
      for (let wi = 0; wi < block.rows.length; wi++) {
        const row = block.rows[wi];
        if (
          !row.nameplates.trim() &&
          !row.languages.trim() &&
          !row.date.trim()
        ) {
          continue;
        }
        const sig = [
          row.nameplates.trim().toLowerCase(),
          row.languages.trim().toLowerCase(),
          row.date.trim().toLowerCase(),
        ].join("\u0000");
        if (seenSigs.has(sig)) {
          add({
            type: "duplicate_entry",
            severity: "warning",
            message: `Duplicate row`,
            location: { tacticIndex: ti, regionIndex: ri, rowIndex: wi },
            context: {
              tactic: tacticLabel,
              region: regionLabel,
              row: row.nameplates || "row",
              fieldLabel: "Row",
              currentValue: `Row ${wi + 1}`,
              expectedValue: `Same as row ${seenSigs.get(sig)! + 1}`,
            },
            elementId: `row-${row.id}`,
            fix: (draft) => {
              draft.tactics[ti].regions[ri].rows.splice(wi, 1);
            },
          });
        } else {
          seenSigs.set(sig, wi);
        }
      }

      // ─── Per-row validators ───────────────────────────────────────────────
      // NOTE: Duplicate nameplate detection is intentionally within-row only.
      // The same nameplate legitimately appears in multiple rows when different
      // sub-regions (combined into one block) went live on different dates.
      // Cross-row or cross-region duplicate checking causes false positives.
      for (let wi = 0; wi < block.rows.length; wi++) {
        const row = block.rows[wi];
        if (
          !row.nameplates.trim() &&
          !row.languages.trim() &&
          !row.date.trim()
        ) {
          continue;
        }
        const rowElId = `row-${row.id}`;
        const loc: ValidationLocation = { tacticIndex: ti, regionIndex: ri, rowIndex: wi };

        // 1. Missing language
        if (isDateGroupedRow(row)) {
          for (const seg of splitDateGroupedSegments(row.nameplates)) {
            const langStr = languagesFromSegment(seg);
            if (langStr && isAllLangLanguages(langStr)) continue;
            if (validLanguageCodes.size > 0 && langStr) {
              const langs = langStr
                .split(/[,&]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              for (const lang of langs) {
                if (!validLanguageCodes.has(lang.toUpperCase())) {
                  const upper = lang.toUpperCase();
                  const close = [...validLanguageCodes].find((c) =>
                    c.startsWith(upper.slice(0, 2))
                  );
                  add({
                    type: "invalid_language",
                    severity: "error",
                    message: `Invalid language code "${lang}"`,
                    location: { ...loc, field: "languages" },
                    context: {
                      tactic: tacticLabel,
                      region: regionLabel,
                      row: row.nameplates || "row",
                      fieldLabel: "Language",
                      currentValue: lang,
                      expectedValue: close,
                    },
                    elementId: rowElId,
                  });
                }
              }
              const seen = new Set<string>();
              const dups = new Set<string>();
              for (const l of langs) {
                const k = l.toLowerCase();
                if (seen.has(k)) dups.add(l);
                else seen.add(k);
              }
              if (dups.size > 0) {
                const dupList = Array.from(dups).join(", ");
                add({
                  type: "duplicate_language",
                  severity: "warning",
                  message: `Duplicate language${dups.size > 1 ? "s" : ""}: ${dupList}`,
                  location: { ...loc, field: "languages" },
                  context: {
                    tactic: tacticLabel,
                    region: regionLabel,
                    row: row.nameplates || "row",
                    fieldLabel: "Language",
                    currentValue: langStr,
                    expectedValue: langs
                      .filter(
                        (l, i, a) =>
                          a.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i
                      )
                      .join(", "),
                  },
                  elementId: rowElId,
                });
              }
            }
          }
        } else if (!row.languages.trim()) {
          add({
            type: "missing_language",
            severity: "error",
            message: `Missing language`,
            location: { ...loc, field: "languages" },
            context: {
              tactic: tacticLabel,
              region: regionLabel,
              row: row.nameplates || "row",
              fieldLabel: "Language",
              currentValue: "(empty)",
            },
            elementId: rowElId,
          });
        } else if (isAllLangLanguages(row.languages)) {
          // Generated shorthand when all configured languages share the same go-live date.
        } else {
          // 2. Validate each individual language against the library
          if (validLanguageCodes.size > 0) {
            const langs = row.languages
              .split(/[,&]+/)
              .map((s) => s.trim())
              .filter(Boolean);
            for (const lang of langs) {
              if (!validLanguageCodes.has(lang.toUpperCase())) {
                // Find closest match for expected value
                const upper = lang.toUpperCase();
                const close = [...validLanguageCodes].find(
                  (c) => c.startsWith(upper.slice(0, 2))
                );
                add({
                  type: "invalid_language",
                  severity: "error",
                  message: `Invalid language code "${lang}"`,
                  location: { ...loc, field: "languages" },
                  context: {
                    tactic: tacticLabel,
                    region: regionLabel,
                    row: row.nameplates || "row",
                    fieldLabel: "Language",
                    currentValue: lang,
                    expectedValue: close,
                  },
                  elementId: rowElId,
                });
              }
            }
          }

          // 3. Duplicate language within this row
          const langs = row.languages
            .split(/[,&]+/)
            .map((s) => s.trim())
            .filter(Boolean);
          const seen = new Set<string>();
          const dups = new Set<string>();
          for (const l of langs) {
            const k = l.toLowerCase();
            if (seen.has(k)) dups.add(l);
            else seen.add(k);
          }
          if (dups.size > 0) {
            const dupList = Array.from(dups).join(", ");
            add({
              type: "duplicate_language",
              severity: "warning",
              message: `Duplicate language${dups.size > 1 ? "s" : ""}: ${dupList}`,
              location: { ...loc, field: "languages" },
              context: {
                tactic: tacticLabel,
                region: regionLabel,
                row: row.nameplates || "row",
                fieldLabel: "Language",
                currentValue: row.languages,
                expectedValue: langs
                  .filter((l, i, a) =>
                    a.findIndex((x) => x.toLowerCase() === l.toLowerCase()) === i
                  )
                  .join(", "),
              },
              elementId: rowElId,
              fix: (draft) => {
                const seenFix = new Set<string>();
                const deduped = draft.tactics[ti].regions[ri].rows[wi].languages
                  .split(/[,&]+/)
                  .map((s) => s.trim())
                  .filter((s) => {
                    if (!s) return false;
                    const k = s.toLowerCase();
                    if (seenFix.has(k)) return false;
                    seenFix.add(k);
                    return true;
                  });
                draft.tactics[ti].regions[ri].rows[wi].languages =
                  deduped.length <= 2
                    ? deduped.join(" & ")
                    : deduped.slice(0, -1).join(", ") + " & " + deduped[deduped.length - 1];
              },
            });
          }
        }

        // 3b. Duplicate nameplate within this row (e.g. "TacomaGas & TacomaGas")
        if (row.nameplates.trim()) {
          const npItems = rowNameplateTokens(row);
          const seenNp = new Set<string>();
          const dupNp = new Set<string>();
          for (const np of npItems) {
            const k = np.toLowerCase();
            if (seenNp.has(k)) dupNp.add(np);
            else seenNp.add(k);
          }
          if (dupNp.size > 0) {
            const dupList = Array.from(dupNp).join(", ");
            add({
              type: "duplicate_nameplate",
              severity: "warning",
              message: `Duplicate nameplate${dupNp.size > 1 ? "s" : ""}: ${dupList}`,
              location: { ...loc, field: "nameplates" },
              context: {
                tactic: tacticLabel,
                region: regionLabel,
                row: row.nameplates || "row",
                fieldLabel: "Nameplate",
                currentValue: row.nameplates,
                expectedValue: npItems
                  .filter((n, i, a) =>
                    a.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i
                  )
                  .join(" & "),
              },
              elementId: rowElId,
              fix: (draft) => {
                const seenFix = new Set<string>();
                const deduped = draft.tactics[ti].regions[ri].rows[wi].nameplates
                  .split(/[,&]+/)
                  .map((s) => s.trim())
                  .filter((s) => {
                    if (!s) return false;
                    const k = s.toLowerCase();
                    if (seenFix.has(k)) return false;
                    seenFix.add(k);
                    return true;
                  });
                draft.tactics[ti].regions[ri].rows[wi].nameplates =
                  deduped.length <= 2
                    ? deduped.join(" & ")
                    : deduped.slice(0, -1).join(" & ") + " & " + deduped[deduped.length - 1];
              },
            });
          }
        }

        // 4. Validate each individual nameplate against the library
        if (row.nameplates.trim() && validNameplateNames.size > 0) {
          const names = rowNameplateTokens(row);
          for (const np of names) {
            if (!validNameplateNames.has(np)) {
              // Check for a close match (case-insensitive)
              const close = [...validNameplateNames].find(
                (n) => n.toLowerCase() === np.toLowerCase()
              );
              add({
                type: "invalid_nameplate",
                severity: "error",
                message: `Invalid nameplate "${np}"`,
                location: { ...loc, field: "nameplates" },
                context: {
                  tactic: tacticLabel,
                  region: regionLabel,
                  row: row.nameplates,
                  fieldLabel: "Nameplate",
                  currentValue: np,
                  expectedValue: close,
                },
                elementId: rowElId,
                // If there is an exact case mismatch, offer a fix
                fix: close
                  ? (draft) => {
                      draft.tactics[ti].regions[ri].rows[wi].nameplates =
                        draft.tactics[ti].regions[ri].rows[wi].nameplates.replace(
                          new RegExp(np.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"),
                          close
                        );
                    }
                  : undefined,
              });
            }
          }
        }

        // 5. Missing date
        if (!row.date.trim()) {
          add({
            type: "missing_date",
            severity: "error",
            message: `Missing date`,
            location: { ...loc, field: "date" },
            context: {
              tactic: tacticLabel,
              region: regionLabel,
              row: row.nameplates || "row",
              fieldLabel: "Date",
              currentValue: "(empty)",
            },
            elementId: rowElId,
          });
        } else {
          const parsed = parseDateStr(row.date);

          // 5a. Unparseable date format
          if (!parsed) {
            add({
              type: "invalid_date",
              severity: "warning",
              message: `Unrecognised date format "${row.date}"`,
              location: { ...loc, field: "date" },
              context: {
                tactic: tacticLabel,
                region: regionLabel,
                row: row.nameplates || "row",
                fieldLabel: "Date",
                currentValue: row.date,
                expectedValue: "Mon DD (Weekday)",
              },
              elementId: rowElId,
            });
          } else {
            // 5b. Impossible date (e.g. Feb 30)
            if (isImpossibleDate(parsed.month, parsed.day, generatedAt)) {
              add({
                type: "invalid_date",
                severity: "error",
                message: `Impossible date "${row.date}"`,
                location: { ...loc, field: "date" },
                context: {
                  tactic: tacticLabel,
                  region: regionLabel,
                  row: row.nameplates || "row",
                  fieldLabel: "Date",
                  currentValue: row.date,
                },
                elementId: rowElId,
              });
            } else if (!parsed.weekday) {
              // 5c. Missing weekday
              const suggestion = buildCorrectedDate(parsed.month, parsed.day, generatedAt);
              add({
                type: "missing_weekday",
                severity: "warning",
                message: `Missing weekday in "${row.date}"`,
                location: { ...loc, field: "date" },
                context: {
                  tactic: tacticLabel,
                  region: regionLabel,
                  row: row.nameplates || "row",
                  fieldLabel: "Date",
                  currentValue: row.date,
                  expectedValue: suggestion,
                },
                elementId: rowElId,
                suggestion,
                fix: (draft) => {
                  draft.tactics[ti].regions[ri].rows[wi].date = suggestion;
                },
              });
            } else {
              // 5d. Weekday present — verify it's correct
              const actual = getActualWeekday(parsed.month, parsed.day, generatedAt);
              const parsedDay = parsed.weekday.slice(0, 3);
              if (actual && actual.slice(0, 3) !== parsedDay) {
                const suggestion = buildCorrectedDate(parsed.month, parsed.day, generatedAt);
                add({
                  type: "weekday_mismatch",
                  severity: "warning",
                  message: `Incorrect weekday — "${row.date}" should be (${actual})`,
                  location: { ...loc, field: "date" },
                  context: {
                    tactic: tacticLabel,
                    region: regionLabel,
                    row: row.nameplates || "row",
                    fieldLabel: "Weekday",
                    currentValue: `(${parsedDay})`,
                    expectedValue: `(${actual})`,
                  },
                  elementId: rowElId,
                  suggestion,
                  fix: (draft) => {
                    draft.tactics[ti].regions[ri].rows[wi].date = suggestion;
                  },
                });
              }
            }
          }
        }

        // 6. Extra / inconsistent spacing
        const hasDoubleSpace =
          /\s{2,}/.test(row.nameplates) ||
          /\s{2,}/.test(row.languages) ||
          /\s{2,}/.test(row.date);
        const hasLeadTrail =
          row.nameplates !== row.nameplates.trim() ||
          row.languages !== row.languages.trim() ||
          row.date !== row.date.trim();
        const hasSpaceBeforeComma =
          /\s,/.test(row.nameplates) || /\s,/.test(row.languages);
        const hasSpaceBeforeParen = /\s\(/.test(row.languages);

        if (hasDoubleSpace || hasLeadTrail || hasSpaceBeforeComma || hasSpaceBeforeParen) {
          add({
            type: "extra_space",
            severity: "warning",
            message: `Extra spacing detected`,
            location: { ...loc },
            context: {
              tactic: tacticLabel,
              region: regionLabel,
              row: row.nameplates || "row",
              fieldLabel: "Formatting",
              currentValue: [
                hasDoubleSpace && "double spaces",
                hasLeadTrail && "leading/trailing spaces",
                hasSpaceBeforeComma && "space before comma",
                hasSpaceBeforeParen && "space before bracket",
              ]
                .filter(Boolean)
                .join(", "),
            },
            elementId: rowElId,
            fix: (draft) => {
              const r = draft.tactics[ti].regions[ri].rows[wi];
              r.nameplates = r.nameplates
                .replace(/\s{2,}/g, " ")
                .replace(/\s,/g, ",")
                .trim();
              r.languages = r.languages
                .replace(/\s{2,}/g, " ")
                .replace(/,\s{2,}/g, ", ")
                .replace(/\s,/g, ",")
                .replace(/\s\(/g, " (")
                .trim();
              r.date = r.date.replace(/\s{2,}/g, " ").trim();
            },
          });
        }
      }
    }
  }

  return issues;
}

// ─── Summary helper ───────────────────────────────────────────────────────────

/** Group issues by severity for the panel header summary line. */
export function summariseIssues(issues: ValidationIssue[]): {
  errors: number;
  warnings: number;
} {
  return {
    errors: issues.filter((i) => i.severity === "error").length,
    warnings: issues.filter((i) => i.severity === "warning").length,
  };
}

/** Human-readable label for each issue type. */
export const ISSUE_LABEL: Record<ValidationIssueType, string> = {
  missing_language: "Missing Language",
  missing_date: "Missing Date",
  missing_weekday: "Missing Weekday",
  weekday_mismatch: "Incorrect Weekday",
  duplicate_language: "Duplicate Language",
  duplicate_nameplate: "Duplicate Nameplate",
  invalid_language: "Invalid Language",
  invalid_nameplate: "Invalid Nameplate",
  invalid_date: "Invalid Date",
  invalid_region_date: "Region Header Date",
  invalid_region: "Invalid Region",
  invalid_sub_region: "Invalid Sub Region",
  extra_space: "Extra Spacing",
  duplicate_entry: "Duplicate Row",
  spelling: "Spelling",
};

export function isTacticSummaryIssue(
  issue: ValidationIssue,
  report: TimelineReport
): boolean {
  const tactic = report.tactics[issue.location.tacticIndex];
  return Boolean(tactic && isTacticSummaryTitle(tactic.title));
}

/** Server-side date/weekday errors for one saved Tactic Summary line. */
export function tacticSummaryLineErrorMessages(
  heading: string,
  dateLabel: string,
  generatedAt: string
): string[] {
  const issues: ValidationIssue[] = [];
  let seq = 0;
  validateTacticSummaryTactic(
    {
      id: "summary",
      title: "[TDA] Toyota - Campaign - MC Assets In-market Status:",
      regions: [{ id: "line", heading, dateLabel, rows: [] }],
    },
    0,
    generatedAt,
    new Set(),
    (issue) => {
      seq += 1;
      issues.push({ ...issue, id: `v${seq}` });
    }
  );
  return issues
    .filter((issue) => issue.severity === "error")
    .map((issue) => issue.message);
}
