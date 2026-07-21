/**
 * Timeline clipboard — writes email-safe HTML + plain text.
 *
 * HTML comes only from the email renderer (never from the React preview).
 */

import type { TimelineReport } from "@/lib/timeline";
import { renderTimelineEmailHtml } from "@/lib/timeline/email-renderer";
import { renderTimelinePlainText } from "@/lib/timeline/plaintext-renderer";

/** Copy timeline as text/html (email renderer) + text/plain fallback. */
export async function copyReportToClipboard(
  report: TimelineReport
): Promise<void> {
  const text = renderTimelinePlainText(report);
  const html = renderTimelineEmailHtml(report);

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
