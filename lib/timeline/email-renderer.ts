/**
 * Timeline email HTML renderer (Outlook / Gmail / M365 / Apple Mail).
 *
 * Consumes the shared TimelineReport data model only — independent from the
 * React/Tailwind preview. Uses table-based layout and inline styles so Word’s
 * HTML engine (Outlook Desktop) and Gmail preserve hierarchy after paste/send.
 *
 * Do not import React or Tailwind here.
 */

import type {
  ReportRegionBlock,
  ReportRow,
  TacticReport,
  TimelineReport,
  TraffickingStatusBlock,
} from "@/lib/timeline";
import {
  isEvergreenTitle,
  segmentTopSpacing,
  type SegmentTopSpacing,
  timelineRenderSegments,
} from "@/lib/timeline/render-sections";
import { isTacticSummaryTitle } from "@/lib/timeline/tactic-summary-template";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** ~ preview pl-6 */
const INDENT_REGION_PX = 24;
/** Additional indent under region (~ preview pl-12 total) */
const INDENT_BULLET_PX = 24;

const FONT =
  "font-family:sans-serif;font-size:13px;color:#111111;line-height:1.35;";

const TRAFFICKING_LABEL_FONT =
  "font-family:sans-serif;font-size:13px;font-weight:bold;color:#111111;line-height:1.35;";

const TRAFFICKING_TEXT_FONT =
  "font-family:sans-serif;font-size:13px;font-weight:bold;text-decoration:underline;color:#111111;line-height:1.35;";

function traffickingStatusHtml(block: TraffickingStatusBlock): string {
  const text = block.text.replace(/\s*\n+\s*/g, " ").trim();
  return (
    `<strong style="${TRAFFICKING_LABEL_FONT}">${esc(block.label)}:</strong> ` +
    `<span style="${TRAFFICKING_TEXT_FONT}">${esc(text)}</span>`
  );
}

/** Empty table row used as a blank line — survives Outlook → Gmail better than div/br. */
function spacerRow(heightPx = 12): string {
  return (
    `<tr><td style="height:${heightPx}px;line-height:${heightPx}px;font-size:${heightPx}px;mso-line-height-rule:exactly;">` +
    `&nbsp;</td></tr>`
  );
}

function rowLabel(row: ReportRow): string {
  const langs = row.languages ? ` (${esc(row.languages)})` : "";
  const date = row.date ? ` - ${esc(row.date)}` : "";
  return `${esc(row.nameplates)}${langs}${date}`;
}

function bulletRow(row: ReportRow): string {
  return (
    `<tr>` +
    `<td valign="top" width="14" style="width:14px;padding:0 6px 4px 0;${FONT}">•</td>` +
    `<td valign="top" style="padding:0 0 4px 0;${FONT}">${rowLabel(row)}</td>` +
    `</tr>`
  );
}

function regionTable(
  block: ReportRegionBlock,
  index: number,
  options?: { trailingBlank?: boolean }
): string {
  const datePart = block.dateLabel
    ? ` <span style="font-weight:normal;">${esc(block.dateLabel)}</span>`
    : "";
  const heading =
    `<strong style="font-weight:bold;">${index + 1}. ${esc(block.heading)}${
      block.dateLabel ? ":" : ""
    }</strong>${datePart}`;

  const bullets = block.rows.map(bulletRow).join("");

  return (
    `<tr>` +
    `<td style="padding:0 0 0 ${INDENT_REGION_PX}px;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    `<tr><td style="padding:0 0 0 0;${FONT}">${heading}</td></tr>` +
    spacerRow(10) +
    `<tr><td style="padding:0 0 0 ${INDENT_BULLET_PX}px;">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    bullets +
    `</table></td></tr>` +
    (options?.trailingBlank ? spacerRow(14) : "") +
    `</table></td></tr>`
  );
}

function summaryRegionRow(block: ReportRegionBlock, index: number): string {
  const datePart = block.dateLabel
    ? ` <span style="font-weight:normal;">${esc(block.dateLabel)}</span>`
    : "";
  return (
    `<tr><td style="padding:0 0 2px ${INDENT_REGION_PX}px;${FONT}">` +
    `<strong style="font-weight:bold;">${index + 1}. ${esc(block.heading)}:</strong>${datePart}` +
    `</td></tr>`
  );
}

function summaryTacticTable(
  tactic: TacticReport,
  options?: {
    trafficking?: TraffickingStatusBlock;
    trailingBlank?: boolean;
  }
): string {
  const regionRows = tactic.regions
    .map((block, i) => summaryRegionRow(block, i))
    .join("");
  const traffickingRow = options?.trafficking
    ? spacerRow(14) +
      `<tr><td style="padding:0;${FONT}">${traffickingStatusHtml(options.trafficking)}</td></tr>`
    : "";

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    `<tr><td style="padding:0 0 8px 0;font-family:sans-serif;font-size:15px;font-weight:bold;text-decoration:underline;color:#111111;line-height:1.35;">` +
    `${esc(tactic.title)}` +
    `</td></tr>` +
    spacerRow(8) +
    regionRows +
    traffickingRow +
    (options?.trailingBlank ? spacerRow(12) : "") +
    `</table>`
  );
}

function compactTacticTable(
  tactic: TacticReport,
  options?: { titleBottomPx?: number; trailingBlank?: boolean }
): string {
  const titleBottomPx = options?.titleBottomPx ?? 8;
  const regionRows = tactic.regions
    .map((block, i) => summaryRegionRow(block, i))
    .join("");

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    `<tr><td style="padding:0 0 ${titleBottomPx}px 0;font-family:sans-serif;font-size:15px;font-weight:bold;text-decoration:underline;color:#111111;line-height:1.35;">` +
    `${esc(tactic.title)}` +
    `</td></tr>` +
    spacerRow(8) +
    regionRows +
    (options?.trailingBlank ? spacerRow(12) : "") +
    `</table>`
  );
}

function tacticTable(
  tactic: TacticReport,
  options?: { titleBottomPx?: number; trailingBlank?: boolean }
): string {
  if (isEvergreenTitle(tactic.title)) {
    return compactTacticTable(tactic, options);
  }
  const titleBottomPx = options?.titleBottomPx ?? 12;
  const regions = tactic.regions
    .map((block, i) =>
      regionTable(block, i, {
        trailingBlank: i < tactic.regions.length - 1,
      })
    )
    .join("");

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    `<tr><td style="padding:0 0 ${titleBottomPx}px 0;font-family:sans-serif;font-size:15px;font-weight:bold;text-decoration:underline;color:#111111;line-height:1.35;">` +
    `${esc(tactic.title)}` +
    `</td></tr>` +
    regions +
    (options?.trailingBlank ? spacerRow(18) : "") +
    `</table>`
  );
}

function traffickingStatusLineTable(
  block: TraffickingStatusBlock,
  options?: { trailingBlank?: boolean }
): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    `<tr><td style="padding:0;${FONT}">${traffickingStatusHtml(block)}</td></tr>` +
    (options?.trailingBlank ? spacerRow(12) : "") +
    `</table>`
  );
}

function segmentTopPad(spacing: SegmentTopSpacing): number {
  if (spacing === "compact") return 6;
  if (spacing === "spaced") return 20;
  return 18;
}

function wrapSegment(inner: string, topPad: number): string {
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    (topPad > 0 ? spacerRow(topPad) : "") +
    `<tr><td style="padding:0;${FONT}">${inner}</td></tr></table>`
  );
}

/**
 * Render a TimelineReport to Outlook/Gmail-safe HTML for clipboard paste.
 */
export function renderTimelineEmailHtml(report: TimelineReport): string {
  const segments = timelineRenderSegments(report);
  const parts: string[] = [];
  let previous: (typeof segments)[number] | null = null;

  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const spacing = segmentTopSpacing(previous, segment);
    const topPad = parts.length === 0 ? 0 : segmentTopPad(spacing);
    const hasMore = i < segments.length - 1;
    const trailingBlank =
      hasMore && segmentTopSpacing(segment, segments[i + 1]) === "normal";

    if (
      segment.kind === "tactic" &&
      isTacticSummaryTitle(segment.tactic.title)
    ) {
      const next = segments[i + 1];
      const trafficking = next?.kind === "trafficking" ? next.block : undefined;
      parts.push(
        wrapSegment(
          summaryTacticTable(segment.tactic, { trafficking, trailingBlank }),
          topPad
        )
      );
      previous = trafficking ? next : segment;
      if (trafficking) i += 1;
      continue;
    }

    if (segment.kind === "trafficking") {
      parts.push(
        wrapSegment(
          traffickingStatusLineTable(segment.block, { trailingBlank }),
          topPad
        )
      );
    } else {
      parts.push(
        wrapSegment(
          tacticTable(segment.tactic, {
            titleBottomPx: spacing === "compact" && previous ? 8 : 12,
            trailingBlank,
          }),
          topPad
        )
      );
    }
    previous = segment;
  }

  const body = parts.join("");

  return (
    `<div style="${FONT}">` +
    `<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${FONT}"><![endif]-->` +
    body +
    `<!--[if mso]></td></tr></table><![endif]-->` +
    `</div>`
  );
}
