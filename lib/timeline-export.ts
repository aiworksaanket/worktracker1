/**
 * Campaign Timeline — Copy to Clipboard (V1).
 *
 * Serializes the *edited* in-memory report to rich HTML (for Outlook / Word /
 * Email / Teams) plus a plain-text fallback, matching the continuous bulleted
 * client report format. No files, no external libraries — clipboard only.
 *
 * Other exports (PDF / Word / Excel / Print) are intentionally out of scope for
 * V1 and will be added later.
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

// ─── Plain text ──────────────────────────────────────────────────────────────

function rowText(row: ReportRow): string {
  const langs = row.languages ? ` (${row.languages})` : "";
  const date = row.date ? ` - ${row.date}` : "";
  return `${row.nameplates}${langs}${date}`;
}

function regionText(block: ReportRegionBlock, index: number): string {
  const out: string[] = [];
  const date = block.dateLabel ? `: ${block.dateLabel}` : "";
  out.push(`${index + 1}. ${block.heading}${date}`);
  for (const row of block.rows) out.push(`    • ${rowText(row)}`);
  return out.join("\n");
}

function tacticText(tactic: TacticReport): string {
  // Join regions with a blank line so paste matches preview spacing.
  const body = tactic.regions
    .map((block, i) => regionText(block, i))
    .join("\n\n");
  return `${tactic.title}\n\n${body}`;
}

export function reportToPlainText(report: TimelineReport): string {
  // Blank line between tactics (last region → next tactic headline).
  return report.tactics.map(tacticText).join("\n\n") + "\n";
}

// ─── Rich HTML (clipboard) ───────────────────────────────────────────────────

function rowHtml(row: ReportRow): string {
  const langs = row.languages ? ` (${esc(row.languages)})` : "";
  const date = row.date ? ` - ${esc(row.date)}` : "";
  return `<li style="margin:0;line-height:1.35;">${esc(row.nameplates)}${langs}${date}</li>`;
}

function regionHtml(
  block: ReportRegionBlock,
  index: number,
  options?: { trailingBlankLine?: boolean }
): string {
  // Explicit <b> (not CSS font-weight on <li>) so Outlook / Word / email keep
  // region headings bold after paste. Match preview: heading bold, date normal.
  const heading = `<b>${index + 1}. ${esc(block.heading)}${
    block.dateLabel ? ":" : ""
  }</b>`;
  const date = block.dateLabel
    ? ` <span style="font-weight:normal;">${esc(block.dateLabel)}</span>`
    : "";
  const rows = block.rows.map(rowHtml).join("");
  // Use a real <br> blank line — CSS margin collapses in many paste targets.
  const blank = options?.trailingBlankLine
    ? `<div style="margin:0;padding:0;line-height:1.35;font-size:13px;"><br></div>`
    : "";
  return (
    `<div style="margin:0;line-height:1.35;">${heading}${date}` +
    `<ul style="list-style-type:disc;margin:2px 0 0 0;padding-left:20px;font-weight:normal;">${rows}</ul>` +
    `${blank}</div>`
  );
}

function tacticHtml(
  tactic: TacticReport,
  options?: { trailingBlankLine?: boolean }
): string {
  const regions = tactic.regions
    .map((block, i) =>
      regionHtml(block, i, {
        trailingBlankLine: i < tactic.regions.length - 1,
      })
    )
    .join("");
  // Blank line after the last region before the next tactic headline (paste-safe).
  const blank = options?.trailingBlankLine
    ? `<div style="margin:0;padding:0;line-height:1.35;font-size:13px;"><br></div>`
    : "";
  return (
    `<p style="margin:0 0 8px 0;line-height:1.35;"><b><u><span style="font-size:15px;">${esc(tactic.title)}</span></u></b></p>` +
    regions +
    blank
  );
}

export function reportToHtml(report: TimelineReport): string {
  const body = report.tactics
    .map((tactic, i) =>
      tacticHtml(tactic, {
        trailingBlankLine: i < report.tactics.length - 1,
      })
    )
    .join("");
  // Generic sans-serif — paste targets (Outlook/Word) apply their own face.
  return `<div style="font-family:sans-serif;font-size:13px;color:#111;">${body}</div>`;
}

// ─── Clipboard ───────────────────────────────────────────────────────────────

/** Copy both rich (text/html) and plain text to the clipboard. */
export async function copyReportToClipboard(report: TimelineReport): Promise<void> {
  const text = reportToPlainText(report);
  const html = reportToHtml(report);

  try {
    if (
      typeof ClipboardItem !== "undefined" &&
      navigator.clipboard &&
      "write" in navigator.clipboard
    ) {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([text], { type: "text/plain" }),
        }),
      ]);
      return;
    }
  } catch {
    // Fall through to plain-text copy.
  }
  await navigator.clipboard.writeText(text);
}
