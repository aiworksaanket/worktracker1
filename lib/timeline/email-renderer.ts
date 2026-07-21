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
} from "@/lib/timeline";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** ~ preview pl-6 */
const INDENT_REGION_PX = 24;
/** Additional indent under region (~ preview pl-12 total) */
const INDENT_BULLET_PX = 24;

const FONT =
  "font-family:sans-serif;font-size:13px;color:#111111;line-height:1.35;";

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

/**
 * One bullet as its own table row (not relying on Word list CSS).
 * Each item is an independent block so Outlook cannot merge lines.
 */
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
    // Region heading
    `<tr><td style="padding:0 0 0 0;${FONT}">${heading}</td></tr>` +
    // Blank line between heading and bullets
    spacerRow(10) +
    // Bullets
    `<tr><td style="padding:0 0 0 ${INDENT_BULLET_PX}px;">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    bullets +
    `</table></td></tr>` +
    // Blank line after region (except last handled by caller via trailingBlank)
    (options?.trailingBlank ? spacerRow(14) : "") +
    `</table></td></tr>`
  );
}

function tacticTable(
  tactic: TacticReport,
  options?: { trailingBlank?: boolean }
): string {
  const regions = tactic.regions
    .map((block, i) =>
      regionTable(block, i, {
        trailingBlank: i < tactic.regions.length - 1,
      })
    )
    .join("");

  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">` +
    // Title — bold + underline, flush left
    `<tr><td style="padding:0 0 12px 0;font-family:sans-serif;font-size:15px;font-weight:bold;text-decoration:underline;color:#111111;line-height:1.35;">` +
    `${esc(tactic.title)}` +
    `</td></tr>` +
    regions +
    (options?.trailingBlank ? spacerRow(18) : "") +
    `</table>`
  );
}

/**
 * Render a TimelineReport to Outlook/Gmail-safe HTML for clipboard paste.
 */
export function renderTimelineEmailHtml(report: TimelineReport): string {
  const body = report.tactics
    .map((tactic, i) =>
      tacticTable(tactic, {
        trailingBlank: i < report.tactics.length - 1,
      })
    )
    .join("");

  // Minimal fragment Outlook/Word accepts on paste. Tables + inline styles only.
  return (
    `<div style="${FONT}">` +
    `<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="${FONT}"><![endif]-->` +
    body +
    `<!--[if mso]></td></tr></table><![endif]-->` +
    `</div>`
  );
}
