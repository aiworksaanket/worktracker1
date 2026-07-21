/**
 * Campaign Timeline — clipboard / export façade.
 *
 * Preview rendering lives in React (timeline-workspace). Clipboard HTML is
 * produced by the dedicated email renderer for Outlook/Gmail compatibility.
 * Generation/business logic stays in lib/timeline.ts.
 */

export { copyReportToClipboard } from "@/lib/timeline/clipboard";
export { renderTimelineEmailHtml as reportToHtml } from "@/lib/timeline/email-renderer";
export { renderTimelinePlainText as reportToPlainText } from "@/lib/timeline/plaintext-renderer";
