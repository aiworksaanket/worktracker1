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

function regionText(block: ReportRegionBlock): string {
  const out: string[] = [];
  const date = block.dateLabel ? `: ${block.dateLabel}` : "";
  out.push(`• ${block.heading}${date}`);
  for (const row of block.rows) out.push(`    ○ ${rowText(row)}`);
  return out.join("\n");
}

function tacticText(tactic: TacticReport): string {
  const out: string[] = [tactic.title, ""];
  for (const block of tactic.regions) out.push(regionText(block));
  return out.join("\n");
}

export function reportToPlainText(report: TimelineReport): string {
  return report.tactics.map(tacticText).join("\n\n") + "\n";
}

// ─── Rich HTML (clipboard) ───────────────────────────────────────────────────

function rowHtml(row: ReportRow): string {
  const langs = row.languages ? ` (${esc(row.languages)})` : "";
  const date = row.date ? ` - ${esc(row.date)}` : "";
  return `<li style="margin:1px 0;">${esc(row.nameplates)}${langs}${date}</li>`;
}

function regionHtml(block: ReportRegionBlock): string {
  const date = block.dateLabel ? `: ${esc(block.dateLabel)}` : "";
  const rows = block.rows.map(rowHtml).join("");
  return (
    `<li style="margin:2px 0;font-weight:bold;">${esc(block.heading)}${date}` +
    `<ul style="list-style-type:circle;margin:0 0 2px 0;padding-left:28px;font-weight:normal;">${rows}</ul>` +
    `</li>`
  );
}

function tacticHtml(tactic: TacticReport): string {
  const regions = tactic.regions.map(regionHtml).join("");
  return (
    `<p style="margin:14px 0 4px 0;"><b><u><span style="font-size:15px;">${esc(tactic.title)}</span></u></b></p>` +
    `<ul style="list-style-type:disc;margin:0;padding-left:20px;">${regions}</ul>`
  );
}

export function reportToHtml(report: TimelineReport): string {
  const body = report.tactics.map(tacticHtml).join("");
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#111;">${body}</div>`;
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
