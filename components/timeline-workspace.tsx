"use client";

import { useMemo, useReducer, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import { cn } from "@/lib/utils";
import { campaignTypeNavLabel } from "@/lib/campaign-type-label";
import { EmptyState } from "@/components/empty-state";
import { InlineAlert } from "@/components/inline-alert";
import { Button, filterButtonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  generateTimeline,
  saveTimelineTacticSummaries,
  type TimelineFilters,
} from "@/app/(protected)/timeline/actions";
import {
  buildTacticReportTitle,
  formatCampaignLabelWithYear,
  newReportId,
  type ReportRegionBlock,
  type ReportRow,
  type TacticReport,
  type TimelineReport,
  type TraffickingStatusBlock,
} from "@/lib/timeline";
import {
  isEvergreenTitle,
  segmentTopSpacing,
  type SegmentTopSpacing,
  timelineRenderSegments,
} from "@/lib/timeline/render-sections";
import {
  TACTIC_SUMMARY_TITLE_PREFIX,
  TACTIC_SUMMARY_TITLE_SUFFIX,
  TRAFFICKING_STATUS_HEADING,
  TRAFFICKING_STATUS_TEXT_PREFIX,
  TRAFFICKING_STATUS_TEXT_SUFFIX,
  isTacticSummaryTitle,
} from "@/lib/timeline/tactic-summary-template";
import { extractTacticSummarySections } from "@/lib/timeline/tactic-summary-persist";
import {
  extractManualTactics,
  extractTacticOrder,
} from "@/lib/timeline/timeline-edit-persist";
import { copyReportToClipboard } from "@/lib/timeline-export";
import {
  validateReport,
  summariseIssues,
  ISSUE_LABEL,
  isTacticSummaryIssue,
  type ValidationIssue,
  type ValidationLocation,
  type LibrarySet,
} from "@/lib/timeline-validation";

// ─── Public types ─────────────────────────────────────────────────────────────

export type TimelineCampaignOption = {
  id: string;
  name: string;
  campaignType: string;
};

type Props = {
  campaignTypes: string[];
  campaigns: TimelineCampaignOption[];
  /** Language codes from the DB library, e.g. ["CHS","CHT","FIL"]. */
  validLanguages: string[];
  /** Nameplate names from the DB library, e.g. ["TacomaGas","RAV4PlugHyb"]. */
  validNameplates: string[];
  /** Region names from the DB library, e.g. ["PAC","CEN","ATL","VTDA","BCITDA"]. */
  validRegions: string[];
};

// ─── Undo / Redo history reducer ──────────────────────────────────────────────

type HistoryState = {
  past: TimelineReport[];
  present: TimelineReport | null;
  future: TimelineReport[];
};

type HistoryAction =
  | { type: "INIT"; report: TimelineReport }
  | { type: "CLEAR" }
  | { type: "MUTATE"; fn: (draft: TimelineReport) => void }
  | { type: "UNDO" }
  | { type: "REDO" };

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case "INIT":
      return { past: [], present: action.report, future: [] };

    case "CLEAR":
      return { past: [], present: null, future: [] };

    case "MUTATE": {
      if (!state.present) return state;
      const next = structuredClone(state.present);
      action.fn(next);
      return {
        past: [...state.past.slice(-49), state.present],
        present: next,
        future: [],
      };
    }

    case "UNDO":
      if (state.past.length === 0 || !state.present) return state;
      return {
        past: state.past.slice(0, -1),
        present: state.past[state.past.length - 1],
        future: [state.present, ...state.future].slice(0, 50),
      };

    case "REDO":
      if (state.future.length === 0 || !state.present) return state;
      return {
        past: [...state.past, state.present].slice(-50),
        present: state.future[0],
        future: state.future.slice(1),
      };

    default:
      return state;
  }
}

// ─── Change summary ───────────────────────────────────────────────────────────

function computeChangeSummary(
  original: TimelineReport | null,
  current: TimelineReport
): string[] {
  if (!original) return ["Preview saved. Ready to copy."];

  const changes: string[] = [];
  let titleEdits = 0;
  let rowEdits = 0;
  let dateEdits = 0;

  const maxTi = Math.max(original.tactics.length, current.tactics.length);
  for (let ti = 0; ti < maxTi; ti++) {
    const ot = original.tactics[ti];
    const ct = current.tactics[ti];
    if (!ot || !ct) { rowEdits++; continue; }
    if (ot.title !== ct.title) titleEdits++;
    const maxRi = Math.max(ot.regions.length, ct.regions.length);
    for (let ri = 0; ri < maxRi; ri++) {
      const or_ = ot.regions[ri];
      const cr_ = ct.regions[ri];
      if (!or_ || !cr_) { rowEdits++; continue; }
      const maxWi = Math.max(or_.rows.length, cr_.rows.length);
      for (let wi = 0; wi < maxWi; wi++) {
        const ow = or_.rows[wi];
        const cw = cr_.rows[wi];
        if (!ow || !cw) { rowEdits++; continue; }
        if (ow.nameplates !== cw.nameplates || ow.languages !== cw.languages) rowEdits++;
        if (ow.date !== cw.date) dateEdits++;
      }
    }
  }

  if (titleEdits > 0) changes.push(titleEdits === 1 ? "Title edited" : `${titleEdits} titles edited`);
  if (rowEdits > 0) changes.push(`${rowEdits} row${rowEdits !== 1 ? "s" : ""} modified`);
  if (dateEdits > 0) changes.push(`${dateEdits} date${dateEdits !== 1 ? "s" : ""} updated`);

  if (
    original.traffickingStatus?.text !== current.traffickingStatus?.text ||
    original.traffickingStatus?.label !== current.traffickingStatus?.label
  ) {
    changes.push("Trafficking Status edited");
  }

  return changes.length > 0 ? changes : ["No content changes detected."];
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TimelineWorkspace({
  campaignTypes,
  campaigns,
  validLanguages,
  validNameplates,
  validRegions,
}: Props) {
  // Campaign type is page-local — selected from the Campaign dropdown (not URL/sidebar).
  const initialType = campaignTypes[0] ?? "";
  const [campaignType, setCampaignType] = useState<string>(initialType);
  const [campaignId, setCampaignId] = useState<string>(
    () => campaigns.find((c) => c.campaignType === initialType)?.id ?? ""
  );
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  // ── Report + history ─────────────────────────────────────────────────────────
  const [histState, dispatch] = useReducer(historyReducer, {
    past: [],
    present: null,
    future: [],
  });
  const report = histState.present;
  const canUndo = histState.past.length > 0;
  const canRedo = histState.future.length > 0;

  // ── Modification tracking ────────────────────────────────────────────────────
  const [isModified, setIsModified] = useState(false);
  const [savedReport, setSavedReport] = useState<TimelineReport | null>(null);
  const [generatedReport, setGeneratedReport] = useState<TimelineReport | null>(null);

  // ── UI state ─────────────────────────────────────────────────────────────────
  const [eventCount, setEventCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  // ── Unsaved changes guard ────────────────────────────────────────────────────
  const [showUnsavedDialog, setShowUnsavedDialog] = useState(false);
  const [pendingFilters, setPendingFilters] = useState<TimelineFilters | null>(null);
  const [addTacticOpen, setAddTacticOpen] = useState(false);
  const [newTacticName, setNewTacticName] = useState("");
  const [newTacticRegion, setNewTacticRegion] = useState("");
  const [newTacticStatus, setNewTacticStatus] = useState("");
  const [newTacticNameplate, setNewTacticNameplate] = useState("");
  const [newTacticLanguages, setNewTacticLanguages] = useState("");
  const [newTacticRowDate, setNewTacticRowDate] = useState("");

  // ── Update Changes feedback ──────────────────────────────────────────────────
  const [showUpdateDone, setShowUpdateDone] = useState(false);
  const [updateSummary, setUpdateSummary] = useState<string[]>([]);

  // ── Validation ───────────────────────────────────────────────────────────────
  const [showValidation, setShowValidation] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [highlightedField, setHighlightedField] = useState<ValidationLocation["field"] | null>(null);

  // ── Derived ──────────────────────────────────────────────────────────────────
  function resetGeneratedState() {
    dispatch({ type: "CLEAR" });
    setIsModified(false);
    setSavedReport(null);
    setGeneratedReport(null);
    setError(null);
    setShowValidation(false);
    setEventCount(0);
    setIsEditing(false);
    setShowUpdateDone(false);
  }

  function handleCampaignTypeChange(nextType: string) {
    setCampaignType(nextType);
    setCampaignId(
      campaigns.find((c) => c.campaignType === nextType)?.id ?? ""
    );
    resetGeneratedState();
  }

  // Build stable Sets for the validation engine (avoid re-creating on every render).
  const librarySet = useMemo<LibrarySet>(
    () => ({
      validLanguageCodes: new Set(validLanguages.map((l) => l.toUpperCase())),
      validNameplateNames: new Set(validNameplates),
      validRegionNames: new Set(validRegions),
    }),
    [validLanguages, validNameplates, validRegions]
  );

  const validationIssues = useMemo(
    () =>
      report
        ? validateReport(report, report.generatedAt, librarySet)
        : [],
    [report, librarySet]
  );

  // ── Handlers ─────────────────────────────────────────────────────────────────

  /** All in-memory edits; never touches Tracker / Timeline events / DB. */
  function mutate(fn: (draft: TimelineReport) => void) {
    dispatch({ type: "MUTATE", fn });
    setIsModified(true);
  }

  function handleUndo() {
    dispatch({ type: "UNDO" });
  }

  function handleRedo() {
    dispatch({ type: "REDO" });
    setIsModified(true);
  }

  function move<T>(arr: T[], i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  function buildFilters(): TimelineFilters {
    return {
      campaignType,
      campaignId: campaignId || null,
      startDate: startDate || null,
      endDate: endDate || null,
    };
  }

  /** Click handler for the Generate button — guards against unsaved changes. */
  function handleGenerate() {
    if (isModified && report) {
      setPendingFilters(buildFilters());
      setShowUnsavedDialog(true);
      return;
    }
    doGenerate(buildFilters());
  }

  /** Actually run the server action and initialise history. */
  function doGenerate(filters: TimelineFilters) {
    setError(null);
    setCopied(false);
    setShowValidation(false);
    setHighlightedId(null);
    setHighlightedField(null);
    startTransition(async () => {
      const result = await generateTimeline(filters);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dispatch({ type: "INIT", report: result.report });
      setGeneratedReport(structuredClone(result.report));
      setSavedReport(null);
      setEventCount(result.eventCount);
      setIsEditing(false);
      setIsModified(false);
      setShowUpdateDone(false);
    });
  }

  async function persistTacticSummaries(
    current: TimelineReport
  ): Promise<boolean> {
    if (!campaignId) return true;
    const extracted = extractTacticSummarySections(current);
    const result = await saveTimelineTacticSummaries({
      campaignId,
      regular: extracted.regular,
      festive: extracted.festive,
      manualTactics: extractManualTactics(current),
      tacticOrder: extractTacticOrder(current),
    });
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    return true;
  }

  /** Save preview edits and persist Regular / Festive Tactic Summary lines. */
  function handleUpdateChanges() {
    if (!report) return;
    const summaryIssues = validationIssues.filter((issue) =>
      isTacticSummaryIssue(issue, report)
    );
    if (summaryIssues.length > 0) {
      setShowValidation(true);
      setError(
        "Fix Regular and Festive Tactic Summary issues before saving. Check dates, weekdays, spacing, and spelling."
      );
      return;
    }
    const baseline = savedReport ?? generatedReport;
    const summary = computeChangeSummary(baseline, report);
    setSavedReport(structuredClone(report));
    setError(null);
    startTransition(async () => {
      const persisted = await persistTacticSummaries(report);
      if (!persisted) {
        setIsModified(true);
        return;
      }
      setIsModified(false);
      setUpdateSummary(summary);
      setShowUpdateDone(true);
      setTimeout(() => setShowUpdateDone(false), 5000);
    });
  }

  async function handleCopy() {
    if (!report) return;
    await copyReportToClipboard(report);
    setCopied(true);
    toast.success("Timeline copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }

  function campaignLabelForEditor(): string {
    const campaign = campaigns.find((c) => c.id === campaignId);
    const year = report?.generatedAt
      ? new Date(report.generatedAt).getFullYear()
      : new Date().getFullYear();
    if (!campaign) return "Campaign";
    return formatCampaignLabelWithYear(campaign.name, year);
  }

  function resetAddTacticForm() {
    setNewTacticName("");
    setNewTacticRegion("");
    setNewTacticStatus("");
    setNewTacticNameplate("");
    setNewTacticLanguages("");
    setNewTacticRowDate("");
  }

  function handleAddTactic() {
    const name = newTacticName.trim();
    if (!name) return;
    const heading = newTacticRegion.trim();
    const dateLabel = newTacticStatus.trim();
    const nameplate = newTacticNameplate.trim();
    const languages = newTacticLanguages.trim();
    const rowDate = newTacticRowDate.trim();
    const rows: ReportRow[] =
      nameplate || languages || rowDate
        ? [
            {
              id: newReportId("row"),
              kind: "item",
              nameplates: nameplate,
              languages,
              date: rowDate,
            },
          ]
        : [];
    const regions: ReportRegionBlock[] =
      heading || dateLabel || rows.length > 0
        ? [
            {
              id: newReportId("reg"),
              heading: heading || "All Regions",
              dateLabel,
              rows,
            },
          ]
        : [];
    mutate((d) => {
      d.tactics.push({
        id: newReportId("tac"),
        title: buildTacticReportTitle(campaignLabelForEditor(), name),
        regions,
        manual: true,
        persistKey: newReportId("man"),
      });
    });
    resetAddTacticForm();
    setAddTacticOpen(false);
  }

  function handleAddTacticSummary() {
    const label = campaignLabelForEditor();
    mutate((d) => {
      if (d.tactics.some((t) => isTacticSummaryTitle(t.title))) return;
      d.tactics.unshift({
        id: newReportId("tac"),
        title: `${TACTIC_SUMMARY_TITLE_PREFIX}${label}${TACTIC_SUMMARY_TITLE_SUFFIX}`,
        regions: [],
      });
      if (!d.traffickingStatus) {
        d.traffickingStatus = {
          id: newReportId("trf"),
          label: TRAFFICKING_STATUS_HEADING,
          text: `${TRAFFICKING_STATUS_TEXT_PREFIX}${label}${TRAFFICKING_STATUS_TEXT_SUFFIX}`,
        };
      }
    });
  }

  /** Scroll to and briefly field-highlight the row identified by a validation issue. */
  function handleFocusIssue(issue: ValidationIssue) {
    const eid = issue.elementId ?? null;
    const field = issue.location.field ?? null;
    setHighlightedId(eid);
    setHighlightedField(field);
    if (eid) {
      const el = document.getElementById(eid);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    setTimeout(() => {
      setHighlightedId(null);
      setHighlightedField(null);
    }, 2500);
  }

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="flex flex-col gap-6">

      {/* ── Filters (campaign type selected here — single Timeline page) ─ */}
      <div className="rounded-lg border border-border bg-card overflow-hidden">
        <div className="px-6 py-5">
          {/* Use padding on each control (not flex gap) so spacing survives full page reloads */}
          <div className="flex flex-wrap items-end">
            {campaignTypes.length === 0 && (
              <p className="mb-3 w-full text-sm text-muted-foreground">
                No campaigns yet.
              </p>
            )}

            {/* Campaign type — single source of truth for which timeline to generate */}
            <div className="w-64 shrink-0 pr-6">
              <Field label="Campaign">
                <select
                  value={campaignType}
                  onChange={(e) => handleCampaignTypeChange(e.target.value)}
                  disabled={campaignTypes.length === 0}
                  className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 transition-colors disabled:opacity-50"
                >
                  {campaignTypes.map((typeName) => (
                    <option key={typeName} value={typeName}>
                      {campaignTypeNavLabel(typeName)}
                    </option>
                  ))}
                </select>
              </Field>
            </div>

            {/* Start date */}
            <div className="w-44 shrink-0 pr-6">
              <Field label="Start Date">
                <Input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="h-9 cursor-pointer"
                />
              </Field>
            </div>

            {/* End date */}
            <div className="w-44 shrink-0 pr-6">
              <Field label="End Date">
                <Input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="h-9 cursor-pointer"
                />
              </Field>
            </div>

            {/* Generate button + event count */}
            <div className="flex items-center gap-3 shrink-0 self-end">
              <Button
                variant="outline"
                onClick={handleGenerate}
                disabled={isPending || !campaignType || !campaignId}
                className="h-auto py-1.5"
              >
                {isPending ? "Generating…" : "Generate Timeline"}
              </Button>
              {report && !isPending && (
                <span className="text-xs text-muted-foreground">
                  {eventCount} event{eventCount !== 1 ? "s" : ""} found
                </span>
              )}
            </div>

          </div>
        </div>

      </div>

      {error && <InlineAlert variant="error">{error}</InlineAlert>}

      {/* ── Empty state ───────────────────────────────────────────────────── */}
      {!report && !error && (
        <EmptyState
          title="No timeline generated yet"
          description="Choose a campaign and date range, then click Generate Timeline to build a live in-market report."
        />
      )}

      {/* ── Report section ────────────────────────────────────────────────── */}
      {report && (
        <>
          {/* ── Toolbar ──────────────────────────────────────────────────── */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {/* Left: mode toggle + undo/redo */}
            <div className="flex items-center gap-2">
              <ToggleButton active={!isEditing} onClick={() => setIsEditing(false)}>
                Preview
              </ToggleButton>
              <ToggleButton active={isEditing} onClick={() => setIsEditing(true)}>
                Edit
              </ToggleButton>

              {isEditing && (
                <>
                  <span className="w-px h-4 bg-border mx-1 shrink-0" />
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleUndo}
                    disabled={!canUndo}
                    title="Undo last edit"
                  >
                    ↩ Undo
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleRedo}
                    disabled={!canRedo}
                    title="Redo"
                  >
                    ↪ Redo
                  </Button>
                </>
              )}
            </div>

            {/* Right: unsaved indicator + actions */}
            <div className="flex items-center gap-2 flex-wrap">
              {isModified && (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground select-none">
                  <span className="h-1.5 w-1.5 rounded-full bg-foreground shrink-0" />
                  Unsaved changes
                </span>
              )}
              {isModified && (
                <Button size="sm" variant="outline" onClick={handleUpdateChanges}>
                  Update Changes
                </Button>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowValidation((v) => !v)}
              >
                {validationIssues.length > 0
                  ? `⚠ ${validationIssues.length} Issue${validationIssues.length !== 1 ? "s" : ""}`
                  : showValidation
                  ? "Validation ✓"
                  : "Validate"}
              </Button>
              <Button size="sm" variant="outline" onClick={handleCopy}>
                {copied ? "✓ Copied" : "Copy to Clipboard"}
              </Button>
            </div>
          </div>

          {/* Edit mode disclaimer */}
          {isEditing && (
            <p className="text-xs text-muted-foreground -mt-3">
              Edits affect this preview only — Tracker data is never changed.
            </p>
          )}

          {/* ── Validation panel ─────────────────────────────────────────── */}
          {showValidation && (
            <ValidationPanel
              issues={validationIssues}
              highlightedId={highlightedId}
              onFocus={handleFocusIssue}   /* passes full issue */
              onFix={(fix) => mutate(fix)}
              onClose={() => setShowValidation(false)}
            />
          )}

          {/* ── Update Changes confirmation ───────────────────────────────── */}
          {showUpdateDone && (
            <div className="rounded-lg border border-border bg-card p-4 flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">
                Changes Updated Successfully
              </p>
              {updateSummary.map((s) => (
                <p key={s} className="text-xs text-muted-foreground">
                  ✓ {s}
                </p>
              ))}
            </div>
          )}

          {/* ── Preview Panel — intentionally document/paper styled ───────── */}
          <div className="rounded-lg border border-border bg-card px-12 py-10 shadow-sm">
            {report.tactics.length === 0 && !report.traffickingStatus && (
              <p className="text-sm text-muted-foreground">No data in this report.</p>
            )}
            {(() => {
              const segments = timelineRenderSegments(report);
              const nodes: ReactNode[] = [];
              let previous: (typeof segments)[number] | null = null;

              for (let i = 0; i < segments.length; i++) {
                const segment = segments[i];
                const spacing = segmentTopSpacing(previous, segment);
                const hasPrevious = previous !== null;

                if (
                  segment.kind === "tactic" &&
                  isTacticSummaryTitle(segment.tactic.title)
                ) {
                  const next = segments[i + 1];
                  const trafficking =
                    next?.kind === "trafficking" ? next.block : null;

                  nodes.push(
                    <TacticSummarySection
                      key={segment.tactic.id}
                      tactic={segment.tactic}
                      tacticIndex={segment.tacticIndex}
                      tacticCount={report.tactics.length}
                      trafficking={trafficking}
                      campaignLabel={campaignLabelForEditor()}
                      hasPrevious={hasPrevious}
                      spacing={spacing}
                      isEditing={isEditing}
                      highlightedId={highlightedId}
                      highlightedField={highlightedField}
                      mutate={mutate}
                      move={move}
                    />
                  );

                  previous = trafficking && next ? next : segment;
                  if (trafficking) i += 1;
                  continue;
                }

                if (segment.kind === "trafficking") {
                  nodes.push(
                    <TraffickingStatusLine
                      key={segment.block.id}
                      block={segment.block}
                      hasPrevious={hasPrevious}
                      spacing={spacing}
                      isEditing={isEditing}
                      mutate={mutate}
                    />
                  );
                  previous = segment;
                  continue;
                }

                nodes.push(
                  <TacticView
                    key={segment.tactic.id}
                    tactic={segment.tactic}
                    tacticIndex={segment.tacticIndex}
                    tacticCount={report.tactics.length}
                    hasPrevious={hasPrevious}
                    spacing={spacing}
                    isEditing={isEditing}
                    highlightedId={highlightedId}
                    highlightedField={highlightedField}
                    mutate={mutate}
                    move={move}
                  />
                );
                previous = segment;
              }

              return nodes;
            })()}
            {isEditing ? (
              <div className="mt-8 flex flex-wrap gap-3">
                {!report.tactics.some((t) => isTacticSummaryTitle(t.title)) ? (
                  <button
                    type="button"
                    onClick={handleAddTacticSummary}
                    className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    + Add Tactic Summary
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAddTacticOpen(true)}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  + Add Tactic
                </button>
              </div>
            ) : null}
          </div>

          {/* Copy hint below the report */}
          <div className="flex items-center gap-3">
            <Button onClick={handleCopy} variant="outline" size="sm">
              {copied ? "✓ Copied to clipboard" : "Copy to Clipboard"}
            </Button>
            <span className="text-xs text-muted-foreground">
              Copies formatted text ready to paste into Word or email.
            </span>
          </div>
        </>
      )}

      {/* ── Unsaved changes guard dialog ──────────────────────────────────── */}
      <Dialog
        open={showUnsavedDialog}
        onOpenChange={(open) => {
          if (!open) setShowUnsavedDialog(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>You have unsaved changes</DialogTitle>
            <DialogDescription>
              Your edits to the current preview will be lost if you generate a
              new timeline. What would you like to do?
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2 pt-2">
            <Button
              onClick={() => {
                if (!report) return;
                const summaryIssues = validationIssues.filter((issue) =>
                  isTacticSummaryIssue(issue, report)
                );
                if (summaryIssues.length > 0) {
                  setShowUnsavedDialog(false);
                  setShowValidation(true);
                  setError(
                    "Fix Regular and Festive Tactic Summary issues before saving. Check dates, weekdays, spacing, and spelling."
                  );
                  return;
                }
                const current = report;
                const filters = pendingFilters;
                setShowUnsavedDialog(false);
                setPendingFilters(null);
                startTransition(async () => {
                  const persisted = await persistTacticSummaries(current);
                  if (!persisted) return;
                  setSavedReport(structuredClone(current));
                  setIsModified(false);
                  if (filters) doGenerate(filters);
                });
              }}
            >
              Update Changes, then Generate
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setIsModified(false);
                setShowUnsavedDialog(false);
                if (pendingFilters) doGenerate(pendingFilters);
                setPendingFilters(null);
              }}
            >
              Discard Changes
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setShowUnsavedDialog(false);
                setPendingFilters(null);
              }}
            >
              Cancel
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addTacticOpen}
        onOpenChange={(open) => {
          setAddTacticOpen(open);
          if (!open) resetAddTacticForm();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Tactic</DialogTitle>
            <DialogDescription>
              Adds a section to this Timeline preview only. Tracker and campaign
              data are not changed.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <Field label="Tactic Name">
              <Input
                value={newTacticName}
                onChange={(e) => setNewTacticName(e.target.value)}
                placeholder="Digital Videos"
              />
            </Field>
            <Field label="Region / Line">
              <Input
                value={newTacticRegion}
                onChange={(e) => setNewTacticRegion(e.target.value)}
                placeholder="All Regions"
              />
            </Field>
            <Field label="Timeline / Status">
              <Input
                value={newTacticStatus}
                onChange={(e) => setNewTacticStatus(e.target.value)}
                placeholder="Live from Sep 10 (Thu)"
              />
            </Field>
            <Field label="Nameplate">
              <Input
                value={newTacticNameplate}
                onChange={(e) => setNewTacticNameplate(e.target.value)}
                placeholder="CorollaGas"
              />
            </Field>
            <Field label="Languages">
              <Input
                value={newTacticLanguages}
                onChange={(e) => setNewTacticLanguages(e.target.value)}
                placeholder="ENG, FRE"
              />
            </Field>
            <Field label="Nameplate date">
              <Input
                value={newTacticRowDate}
                onChange={(e) => setNewTacticRowDate(e.target.value)}
                placeholder="Sep 10 (Thu)"
              />
            </Field>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                resetAddTacticForm();
                setAddTacticOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button onClick={handleAddTactic} disabled={!newTacticName.trim()}>
              Add Tactic
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Validation Panel ─────────────────────────────────────────────────────────

function ValidationPanel({
  issues,
  highlightedId,
  onFocus,
  onFix,
  onClose,
}: {
  issues: ValidationIssue[];
  highlightedId: string | null;
  onFocus: (issue: ValidationIssue) => void;
  onFix: (fix: (draft: TimelineReport) => void) => void;
  onClose: () => void;
}) {
  const { errors, warnings } = summariseIssues(issues);

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* ── Panel header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-muted/30">
        <div className="flex items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Validation
          </span>
          {issues.length === 0 ? (
            <span className="text-xs text-muted-foreground">✓ All checks passed</span>
          ) : (
            <span className="text-xs text-muted-foreground">
              {errors > 0 && `${errors} error${errors !== 1 ? "s" : ""}`}
              {errors > 0 && warnings > 0 && "  ·  "}
              {warnings > 0 && `${warnings} warning${warnings !== 1 ? "s" : ""}`}
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded hover:bg-muted transition-colors"
        >
          Close
        </button>
      </div>

      {issues.length === 0 ? (
        <div className="px-4 py-5 text-sm text-muted-foreground">
          No issues found. The timeline looks clean.
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {issues.map((issue) => (
            <ValidationIssueRow
              key={issue.id}
              issue={issue}
              isHighlighted={issue.elementId === highlightedId}
              onFocus={onFocus}
              onFix={onFix}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ValidationIssueRow({
  issue,
  isHighlighted,
  onFocus,
  onFix,
}: {
  issue: ValidationIssue;
  isHighlighted: boolean;
  onFocus: (issue: ValidationIssue) => void;
  onFix: (fix: (draft: TimelineReport) => void) => void;
}) {
  const ctx = issue.context;
  const isError = issue.severity === "error";
  const label = ISSUE_LABEL[issue.type] ?? issue.type;

  // Determine which fix button to show
  const showApply =
    (issue.type === "weekday_mismatch" ||
      issue.type === "missing_weekday" ||
      issue.type === "invalid_region_date") &&
    issue.fix &&
    issue.suggestion;

  const showFix =
    !showApply &&
    issue.fix;

  return (
    <li
      className={cn(
        "px-4 py-3 text-sm transition-colors",
        issue.elementId && "cursor-pointer hover:bg-muted/30",
        isHighlighted && "bg-muted/50"
      )}
      onClick={() => onFocus(issue)}
    >
      <div className="flex items-start justify-between gap-3">
        {/* Left: icon + details */}
        <div className="flex items-start gap-2 min-w-0">
          <span
            className={cn(
              "shrink-0 font-bold text-sm mt-px",
              isError ? "text-foreground" : "text-muted-foreground"
            )}
          >
            {isError ? "✗" : "⚠"}
          </span>

          <div className="min-w-0 flex flex-col gap-0.5">
            {/* Headline */}
            <span className={cn("font-semibold", isError ? "text-foreground" : "text-foreground")}>
              {label}
            </span>

            {/* Breadcrumb: Tactic › Region › Row */}
            {ctx && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground flex-wrap">
                <span>{ctx.tactic}</span>
                <span className="opacity-40">›</span>
                <span>{ctx.region}</span>
                {ctx.row && (
                  <>
                    <span className="opacity-40">›</span>
                    <span className="truncate max-w-[160px]">{ctx.row}</span>
                  </>
                )}
              </div>
            )}

            {/* Current value → Expected value */}
            {ctx && (
              <div className="flex items-center gap-1.5 text-xs flex-wrap mt-0.5">
                <span className="text-muted-foreground">{ctx.fieldLabel}:</span>
                <code className="rounded bg-muted px-1 py-px text-foreground font-mono">
                  {ctx.currentValue}
                </code>
                {ctx.expectedValue && (
                  <>
                    <span className="text-muted-foreground">→</span>
                    <code className="rounded bg-muted px-1 py-px text-foreground font-mono">
                      {ctx.expectedValue}
                    </code>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: action buttons */}
        <div
          className="flex items-center gap-1.5 shrink-0 pt-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {showApply && (
            <button
              onClick={() => onFix(issue.fix!)}
              className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted transition-colors whitespace-nowrap"
            >
              Apply
            </button>
          )}
          {showFix && (
            <button
              onClick={() => onFix(issue.fix!)}
              className="rounded border border-border px-2 py-0.5 text-xs hover:bg-muted transition-colors"
            >
              Fix
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

// ─── Timeline preview layout (formatting only — not generation logic) ─────────

/** Level 1: main tactic title — flush left. */
const TIMELINE_TITLE_CLASS =
  "text-[15px] font-bold underline underline-offset-2 leading-snug pl-0 ml-0";

/** Uniform body text — summary lines, regions, sub-regions, nameplate rows. */
const TIMELINE_BODY_TEXT_CLASS = "text-[13px] leading-normal text-foreground";

const TIMELINE_TITLE_SPACING = {
  compact: "mb-2",
  normal: "mb-4",
} as const;

const TIMELINE_SECTION_SPACING = {
  compact: "mt-2",
  spaced: "mt-5",
  normal: "mt-10",
} as const;

/** Indented numbered lines (summary + evergreen + normal regions). */
const TIMELINE_LINE_CLASS = cn("pl-6", TIMELINE_BODY_TEXT_CLASS);

/** Red ring applied to the specific inline field being flagged. */
const FH = "rounded-sm bg-destructive/10 ring-1 ring-inset ring-destructive/40";

/** Trafficking Status label — bold, no underline. */
const TIMELINE_TRAFFICKING_LABEL_CLASS = cn(
  TIMELINE_BODY_TEXT_CLASS,
  "font-bold pl-0 ml-0"
);

/** Trafficking Status body — bold with underline. */
const TIMELINE_TRAFFICKING_TEXT_CLASS = cn(
  TIMELINE_BODY_TEXT_CLASS,
  "font-bold underline underline-offset-2"
);

/** Gap between last Tactic Summary line and Trafficking Status headline. */
const TIMELINE_TRAFFICKING_TOP_SPACING = "mt-5";

/** Level 2: numbered region block — one indent from the title. */
const TIMELINE_REGION_CLASS = TIMELINE_LINE_CLASS;

/** Level 3: nameplate bullets — two indents below the title. */
const TIMELINE_NAMEPLATE_LIST_CLASS = cn(
  "list-disc list-outside pl-12 ml-0 mt-4 mb-0 flex flex-col gap-0 font-normal marker:text-foreground",
  TIMELINE_BODY_TEXT_CLASS
);

// ─── Tactic report ────────────────────────────────────────────────────────────

function sectionTopClass(hasPrevious: boolean, spacing: SegmentTopSpacing): string {
  if (!hasPrevious) return "";
  return TIMELINE_SECTION_SPACING[spacing];
}

function TacticSummarySection({
  tactic,
  tacticIndex,
  tacticCount,
  trafficking,
  campaignLabel,
  hasPrevious,
  spacing,
  isEditing,
  highlightedId,
  highlightedField,
  mutate,
  move,
}: {
  tactic: TacticReport;
  tacticIndex: number;
  tacticCount: number;
  trafficking: TraffickingStatusBlock | null;
  campaignLabel: string;
  hasPrevious: boolean;
  spacing: SegmentTopSpacing;
  isEditing: boolean;
  highlightedId: string | null;
  highlightedField: ValidationLocation["field"] | null;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  move: <T>(arr: T[], i: number, dir: -1 | 1) => void;
}) {
  return (
    <section className={sectionTopClass(hasPrevious, spacing)}>
      <div className="flex flex-wrap items-start gap-2">
        {isEditing ? (
          <input
            value={tactic.title}
            onChange={(e) =>
              mutate((d) => {
                d.tactics[tacticIndex].title = e.target.value;
              })
            }
            className={cn(
              "min-w-0 flex-1 bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none font-bold underline underline-offset-2",
              TIMELINE_TITLE_CLASS,
              TIMELINE_TITLE_SPACING.compact
            )}
          />
        ) : (
          <p
            className={cn(
              TIMELINE_TITLE_CLASS,
              TIMELINE_TITLE_SPACING.compact,
              "min-w-0 flex-1 text-foreground break-words"
            )}
          >
            {tactic.title}
          </p>
        )}
        {isEditing ? (
          <RowControls
            onUp={
              tacticIndex > 0
                ? () => mutate((d) => move(d.tactics, tacticIndex, -1))
                : undefined
            }
            onDown={
              tacticIndex < tacticCount - 1
                ? () => mutate((d) => move(d.tactics, tacticIndex, 1))
                : undefined
            }
            onDelete={() =>
              mutate((d) => {
                d.tactics.splice(tacticIndex, 1);
              })
            }
          />
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        {tactic.regions.length === 0 && isEditing ? (
          <p className={cn(TIMELINE_LINE_CLASS, "text-muted-foreground")}>
            No timeline items
          </p>
        ) : null}
        {tactic.regions.map((block, ri) => (
          <SummaryLineView
            key={block.id}
            block={block}
            index={ri}
            tacticIndex={tacticIndex}
            regionIndex={ri}
            regionCount={tactic.regions.length}
            isEditing={isEditing}
            highlightedId={highlightedId}
            highlightedField={highlightedField}
            mutate={mutate}
            move={move}
          />
        ))}
      </div>

      {isEditing ? (
        <button
          type="button"
          onClick={() =>
            mutate((d) => {
              d.tactics[tacticIndex].regions.push({
                id: newReportId("reg"),
                heading: "New Tactic",
                dateLabel: "",
                rows: [],
              });
            })
          }
          className="mt-2 pl-6 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          + Add Summary Item
        </button>
      ) : null}

      {trafficking && (
        <TraffickingStatusLine
          block={trafficking}
          hasPrevious={false}
          spacing="compact"
          isEditing={isEditing}
          mutate={mutate}
          embedded
        />
      )}
      {isEditing && !trafficking ? (
        <button
          type="button"
          onClick={() =>
            mutate((d) => {
              d.traffickingStatus = {
                id: newReportId("trf"),
                label: TRAFFICKING_STATUS_HEADING,
                text: `${TRAFFICKING_STATUS_TEXT_PREFIX}${campaignLabel}${TRAFFICKING_STATUS_TEXT_SUFFIX}`,
              };
            })
          }
          className="mt-3 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          + Add Trafficking Status
        </button>
      ) : null}
    </section>
  );
}

function SummaryLineView({
  block,
  index,
  tacticIndex,
  regionIndex,
  regionCount,
  isEditing,
  highlightedId,
  highlightedField,
  mutate,
  move,
}: {
  block: ReportRegionBlock;
  index: number;
  tacticIndex: number;
  regionIndex: number;
  regionCount: number;
  isEditing: boolean;
  highlightedId: string | null;
  highlightedField: ValidationLocation["field"] | null;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  move: <T>(arr: T[], i: number, dir: -1 | 1) => void;
}) {
  const regionElId = `region-${block.id}`;
  const regionHit = highlightedId === regionElId;
  return (
    <div id={regionElId} className={TIMELINE_LINE_CLASS}>
      <div className="flex flex-wrap items-baseline gap-x-1 gap-y-0.5">
        <span className="shrink-0 tabular-nums font-bold">{index + 1}.</span>
        {isEditing ? (
          <span className="inline-flex flex-wrap items-baseline gap-x-1 gap-y-0.5 min-w-0 flex-1">
            <input
              value={block.heading}
              onChange={(e) =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions[regionIndex].heading =
                    e.target.value;
                })
              }
              className={cn(
                TIMELINE_BODY_TEXT_CLASS,
                "font-bold bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none min-w-[140px]",
                regionHit && highlightedField === "heading" && FH
              )}
            />
            <span className="font-bold">:</span>
            <input
              value={block.dateLabel}
              onChange={(e) =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions[regionIndex].dateLabel =
                    e.target.value;
                })
              }
              className={cn(
                TIMELINE_BODY_TEXT_CLASS,
                "font-normal bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none min-w-[180px] flex-1",
                regionHit && highlightedField === "dateLabel" && FH
              )}
              placeholder="Status text"
            />
            <RowControls
              onUp={
                regionIndex > 0
                  ? () =>
                      mutate((d) =>
                        move(d.tactics[tacticIndex].regions, regionIndex, -1)
                      )
                  : undefined
              }
              onDown={
                regionIndex < regionCount - 1
                  ? () =>
                      mutate((d) =>
                        move(d.tactics[tacticIndex].regions, regionIndex, 1)
                      )
                  : undefined
              }
              onDelete={() =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions.splice(regionIndex, 1);
                })
              }
            />
          </span>
        ) : (
          <span className="break-words min-w-0">
            <span className="font-bold">{block.heading}</span>
            <span className="font-bold">:</span>
            {block.dateLabel ? (
              <span className="font-normal"> {block.dateLabel}</span>
            ) : null}
          </span>
        )}
      </div>
    </div>
  );
}

function TraffickingStatusLine({
  block,
  hasPrevious,
  spacing,
  isEditing,
  mutate,
  embedded = false,
}: {
  block: TraffickingStatusBlock;
  hasPrevious: boolean;
  spacing: SegmentTopSpacing;
  isEditing: boolean;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  embedded?: boolean;
}) {
  const line = (
    <div
      id={`trafficking-${block.id}`}
      className={cn(
        "pl-0 ml-0",
        embedded && TIMELINE_TRAFFICKING_TOP_SPACING
      )}
    >
      {isEditing ? (
        <div className="flex flex-wrap items-baseline gap-x-1 min-w-0">
          <input
            value={block.label}
            onChange={(e) =>
              mutate((d) => {
                if (d.traffickingStatus) {
                  d.traffickingStatus.label = e.target.value;
                }
              })
            }
            className={cn(
              TIMELINE_TRAFFICKING_LABEL_CLASS,
              "bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none min-w-[100px] shrink-0"
            )}
          />
          <span className={cn(TIMELINE_TRAFFICKING_LABEL_CLASS, "shrink-0")}>:</span>
          <input
            value={block.text}
            onChange={(e) =>
              mutate((d) => {
                if (d.traffickingStatus) {
                  d.traffickingStatus.text = e.target.value;
                }
              })
            }
            className={cn(
              TIMELINE_TRAFFICKING_TEXT_CLASS,
              "bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none min-w-[12rem] flex-1"
            )}
            placeholder="[TDA] Toyota - Campaign - Regional Trafficking Status"
          />
          <RowControls
            onDelete={() =>
              mutate((d) => {
                d.traffickingStatus = null;
              })
            }
          />
        </div>
      ) : (
        <p className="break-words">
          <span className={TIMELINE_TRAFFICKING_LABEL_CLASS}>{block.label}:</span>{" "}
          <span className={TIMELINE_TRAFFICKING_TEXT_CLASS}>{block.text}</span>
        </p>
      )}
    </div>
  );

  if (embedded) return line;

  return (
    <div className={sectionTopClass(hasPrevious, spacing)}>{line}</div>
  );
}

function TacticView({
  tactic,
  tacticIndex,
  tacticCount,
  hasPrevious,
  spacing,
  isEditing,
  highlightedId,
  highlightedField,
  mutate,
  move,
}: {
  tactic: TacticReport;
  tacticIndex: number;
  tacticCount: number;
  hasPrevious: boolean;
  spacing: SegmentTopSpacing;
  isEditing: boolean;
  highlightedId: string | null;
  highlightedField: ValidationLocation["field"] | null;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  move: <T>(arr: T[], i: number, dir: -1 | 1) => void;
}) {
  const isEvergreen = isEvergreenTitle(tactic.title);
  const titleSpacing =
    isEvergreen || (hasPrevious && spacing === "compact")
      ? TIMELINE_TITLE_SPACING.compact
      : TIMELINE_TITLE_SPACING.normal;

  return (
    <section className={sectionTopClass(hasPrevious, spacing)}>
      <div className="flex flex-wrap items-start gap-2">
        {isEditing ? (
          <input
            value={tactic.title}
            onChange={(e) =>
              mutate((d) => {
                d.tactics[tacticIndex].title = e.target.value;
              })
            }
            className={cn(
              "min-w-0 flex-1 bg-transparent border-b border-dashed border-border/60 focus:border-primary outline-none font-bold underline underline-offset-2",
              TIMELINE_TITLE_CLASS,
              titleSpacing,
            )}
          />
        ) : (
          <p className={cn(TIMELINE_TITLE_CLASS, titleSpacing, "min-w-0 flex-1 text-foreground break-words")}>
            {tactic.title}
          </p>
        )}
        {isEditing ? (
          <RowControls
            onUp={
              tacticIndex > 0
                ? () => mutate((d) => move(d.tactics, tacticIndex, -1))
                : undefined
            }
            onDown={
              tacticIndex < tacticCount - 1
                ? () => mutate((d) => move(d.tactics, tacticIndex, 1))
                : undefined
            }
            onDelete={() =>
              mutate((d) => {
                d.tactics.splice(tacticIndex, 1);
              })
            }
          />
        ) : null}
      </div>

      <div
        className={cn(
          "flex flex-col pl-0 ml-0",
          isEvergreen ? "gap-1" : "space-y-4"
        )}
      >
        {tactic.regions.length === 0 && isEditing ? (
          <p className={cn(TIMELINE_LINE_CLASS, "text-muted-foreground")}>
            No timeline lines
          </p>
        ) : null}
        {tactic.regions.map((block, ri) => (
          <RegionView
            key={block.id}
            block={block}
            tacticIndex={tacticIndex}
            regionIndex={ri}
            regionCount={tactic.regions.length}
            compact={isEvergreen}
            isEditing={isEditing}
            highlightedId={highlightedId}
            highlightedField={highlightedField}
            mutate={mutate}
            move={move}
          />
        ))}
      </div>

      {isEditing ? (
        <button
          type="button"
          onClick={() =>
            mutate((d) => {
              d.tactics[tacticIndex].regions.push({
                id: newReportId("reg"),
                heading: "All Regions",
                dateLabel: "",
                rows: [],
              });
            })
          }
          className="mt-2 pl-6 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
        >
          + Add Timeline Line
        </button>
      ) : null}
    </section>
  );
}

// ─── Region block ─────────────────────────────────────────────────────────────

function RegionView({
  block,
  tacticIndex,
  regionIndex,
  regionCount,
  compact = false,
  isEditing,
  highlightedId,
  highlightedField,
  mutate,
  move,
}: {
  block: ReportRegionBlock;
  tacticIndex: number;
  regionIndex: number;
  regionCount: number;
  compact?: boolean;
  isEditing: boolean;
  highlightedId: string | null;
  highlightedField: ValidationLocation["field"] | null;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  move: <T>(arr: T[], i: number, dir: -1 | 1) => void;
}) {
  const rowsPath = (d: TimelineReport) => d.tactics[tacticIndex].regions[regionIndex].rows;
  const regionElId = `region-${block.id}`;
  const regionHit = highlightedId === regionElId;

  function addTimelineLine() {
    mutate((d) => {
      rowsPath(d).push({
        id: newReportId("row"),
        kind: "item",
        nameplates: "",
        languages: "",
        date: "",
      });
    });
  }

  return (
    <div
      id={regionElId}
      className={cn(
        TIMELINE_REGION_CLASS,
        "text-foreground transition-colors",
        regionHit && !highlightedField && "rounded bg-primary/8"
      )}
    >
      {/* Level 2 — numbered region; heading bold, date normal weight */}
      <div className="flex flex-wrap items-start gap-x-1 gap-y-0.5">
        <span className="shrink-0 tabular-nums font-bold">{regionIndex + 1}.</span>
        {isEditing ? (
          <span className="inline-flex flex-wrap items-start gap-x-1 gap-y-0.5 min-w-0 flex-1">
            <input
              value={block.heading}
              onChange={(e) =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions[regionIndex].heading = e.target.value;
                })
              }
              className={cn(
                TIMELINE_BODY_TEXT_CLASS,
                "font-bold border-b outline-none min-w-[140px]",
                regionHit && highlightedField === "heading"
                  ? "border-solid border-destructive/60 bg-destructive/5"
                  : "bg-transparent border-dashed border-border/60 focus:border-primary"
              )}
              placeholder="Region (Sub Regions)"
            />
            <span className="font-bold">:</span>
            <input
              value={block.dateLabel}
              onChange={(e) =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions[regionIndex].dateLabel = e.target.value;
                })
              }
              className={cn(
                TIMELINE_BODY_TEXT_CLASS,
                "font-normal border-b outline-none min-w-[180px]",
                regionHit && highlightedField === "dateLabel"
                  ? "border-solid border-destructive/60 bg-destructive/5"
                  : "bg-transparent border-dashed border-border/60 focus:border-primary"
              )}
              placeholder="Jun 12 (Fri) onwards"
            />
            <RowControls
              onUp={
                regionIndex > 0
                  ? () => mutate((d) => move(d.tactics[tacticIndex].regions, regionIndex, -1))
                  : undefined
              }
              onDown={
                regionIndex < regionCount - 1
                  ? () => mutate((d) => move(d.tactics[tacticIndex].regions, regionIndex, 1))
                  : undefined
              }
              onDelete={() =>
                mutate((d) => {
                  d.tactics[tacticIndex].regions.splice(regionIndex, 1);
                })
              }
            />
          </span>
        ) : (
          <span className="break-words min-w-0">
            <span className={cn("font-bold", regionHit && highlightedField === "heading" && FH)}>
              {block.heading}
            </span>
            {block.dateLabel ? (
              <>
                <span className="font-bold">: </span>
                <span
                  className={cn(
                    "font-normal whitespace-nowrap",
                    regionHit && highlightedField === "dateLabel" && FH
                  )}
                >
                  {block.dateLabel}
                </span>
              </>
            ) : null}
          </span>
        )}
      </div>

      {/* Level 3 — solid bullets; aligned indent under region header */}
      {block.rows.length > 0 && (
        <ul
          className={cn(
            TIMELINE_NAMEPLATE_LIST_CLASS,
            compact && "mt-1"
          )}
        >
          {block.rows.map((row, ri) => {
            const rowHit = highlightedId === `row-${row.id}`;
            return (
              <RowView
                key={row.id}
                row={row}
                tacticIndex={tacticIndex}
                regionIndex={regionIndex}
                rowIndex={ri}
                rowCount={block.rows.length}
                isEditing={isEditing}
                isHighlighted={rowHit}
                highlightedField={rowHit ? highlightedField : null}
                mutate={mutate}
                move={move}
              />
            );
          })}
        </ul>
      )}

      {isEditing && (
        <button
          type="button"
          onClick={addTimelineLine}
          className="pl-[4.5rem] mt-1.5 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground font-normal"
        >
          + Add Nameplate
        </button>
      )}
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function RowView({
  row,
  tacticIndex,
  regionIndex,
  rowIndex,
  rowCount,
  isEditing,
  isHighlighted,
  highlightedField,
  mutate,
  move,
}: {
  row: ReportRow;
  tacticIndex: number;
  regionIndex: number;
  rowIndex: number;
  rowCount: number;
  isEditing: boolean;
  isHighlighted: boolean;
  highlightedField: ValidationLocation["field"] | null;
  mutate: (fn: (draft: TimelineReport) => void) => void;
  move: <T>(arr: T[], i: number, dir: -1 | 1) => void;
}) {
  const rowsPath = (d: TimelineReport) => d.tactics[tacticIndex].regions[regionIndex].rows;

  function mergeWithNext() {
    mutate((d) => {
      const rows = rowsPath(d);
      const a = rows[rowIndex];
      const b = rows[rowIndex + 1];
      if (!b || a.kind !== "item" || b.kind !== "item") return;
      const langs = Array.from(
        new Set(
          [...a.languages.split(/[,&]/), ...b.languages.split(/[,&]/)]
            .map((s) => s.trim())
            .filter(Boolean)
        )
      );
      a.nameplates = `${a.nameplates} & ${b.nameplates}`;
      a.languages = langs.join(", ");
      rows.splice(rowIndex + 1, 1);
    });
  }

  function splitNameplates() {
    mutate((d) => {
      const rows = rowsPath(d);
      const a = rows[rowIndex];
      if (a.kind !== "item") return;
      const names = a.nameplates
        .split(/[,&]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (names.length <= 1) return;
      const replacements: ReportRow[] = names.map((n) => ({
        id: newReportId("row"),
        kind: "item",
        nameplates: n,
        languages: a.languages,
        date: a.date,
        text: "",
      }));
      rows.splice(rowIndex, 1, ...replacements);
    });
  }

  // ── Preview row — wraps naturally; date stays together on the line ──
  if (!isEditing) {
    const hf = highlightedField;
    return (
      <li
        id={`row-${row.id}`}
        className={cn(
          TIMELINE_BODY_TEXT_CLASS,
          "transition-colors",
          isHighlighted && !hf && "rounded -mx-1 px-1 bg-primary/8"
        )}
      >
        <span className="inline min-w-0">
          {/* Nameplates */}
          <span className={cn(isHighlighted && hf === "nameplates" && FH)}>
            {row.nameplates}
          </span>
          {/* Languages */}
          {row.languages ? (
            <>
              {" "}(
              <span className={cn(isHighlighted && hf === "languages" && FH)}>
                {row.languages}
              </span>
              )
            </>
          ) : null}
          {/* Date */}
          {row.date ? (
            <>
              {" "}
              <span
                className={cn(
                  "whitespace-nowrap",
                  isHighlighted && hf === "date" && FH
                )}
              >
                - {row.date}
              </span>
            </>
          ) : null}
        </span>
      </li>
    );
  }

  // helpers for edit-mode field highlighting
  const editFieldCls = (field: "nameplates" | "languages" | "date") =>
    isHighlighted && highlightedField === field
      ? "border-solid border-destructive/60 bg-destructive/5"
      : "bg-transparent border-dashed border-border/60 focus:border-primary";

  // ── Edit row ──
  return (
    <li
      id={`row-${row.id}`}
      className={cn(
        TIMELINE_BODY_TEXT_CLASS,
        "transition-colors",
        isHighlighted && !highlightedField && "rounded -mx-1 px-1 bg-primary/8"
      )}
    >
      <div className="flex flex-wrap items-start gap-x-1.5 gap-y-1 w-full min-w-0">
        {/* Nameplates — grows to fill available width */}
        <input
          value={row.nameplates}
          onChange={(e) =>
            mutate((d) => {
              rowsPath(d)[rowIndex].nameplates = e.target.value;
            })
          }
          onBlur={(e) => {
            const formatted = formatNameplates(e.target.value);
            if (formatted !== e.target.value) {
              mutate((d) => {
                rowsPath(d)[rowIndex].nameplates = formatted;
              });
            }
          }}
          className={cn(
            "flex-1 min-w-[120px] text-sm border-b outline-none",
            editFieldCls("nameplates")
          )}
          placeholder="Nameplates"
        />

        {/* Languages */}
        <span className="text-muted-foreground self-end pb-px">(</span>
        <input
          value={row.languages}
          onChange={(e) =>
            mutate((d) => {
              rowsPath(d)[rowIndex].languages = e.target.value;
            })
          }
          onBlur={(e) => {
            const formatted = formatLanguages(e.target.value);
            if (formatted !== e.target.value) {
              mutate((d) => {
                rowsPath(d)[rowIndex].languages = formatted;
              });
            }
          }}
          className={cn(
            "flex-1 min-w-[100px] text-sm border-b outline-none",
            editFieldCls("languages")
          )}
          placeholder="Languages"
        />
        <span className="text-muted-foreground self-end pb-px">)-</span>

        {/* Date */}
        <input
          value={row.date}
          onChange={(e) =>
            mutate((d) => {
              rowsPath(d)[rowIndex].date = e.target.value;
            })
          }
          className={cn(
            "w-28 text-sm border-b outline-none",
            editFieldCls("date")
          )}
          placeholder="Jun 12 (Fri)"
        />

        {/* Merge / Split */}
        <button
          type="button"
          title="Merge with next row"
          onClick={mergeWithNext}
          disabled={rowIndex >= rowCount - 1}
          className="h-6 px-1.5 rounded text-xs text-muted-foreground hover:bg-muted disabled:opacity-30"
        >
          Merge
        </button>
        <button
          type="button"
          title="Split nameplates into separate rows"
          onClick={splitNameplates}
          className="h-6 px-1.5 rounded text-xs text-muted-foreground hover:bg-muted"
        >
          Split
        </button>

        <RowControls
          onUp={rowIndex > 0 ? () => mutate((d) => move(rowsPath(d), rowIndex, -1)) : undefined}
          onDown={
            rowIndex < rowCount - 1
              ? () => mutate((d) => move(rowsPath(d), rowIndex, 1))
              : undefined
          }
          onDelete={() =>
            mutate((d) => {
              rowsPath(d).splice(rowIndex, 1);
            })
          }
        />
      </div>
    </li>
  );
}

// ─── Auto-format helpers ──────────────────────────────────────────────────────

/**
 * Normalise a nameplates string on blur:
 * split on & / comma, trim each part, rejoin with " & ".
 */
function formatNameplates(raw: string): string {
  const parts = raw
    .split(/[,&]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return raw;
  return parts.join(" & ");
}

/**
 * Normalise a languages string on blur:
 * split on & / comma, trim + uppercase each code, then format as
 * "A" / "A & B" / "A, B & C" (Oxford-comma style used by the client report).
 */
function formatLanguages(raw: string): string {
  const parts = raw
    .split(/[,&]+/)
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  if (parts.length === 0) return raw;
  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} & ${parts[1]}`;
  return `${parts.slice(0, -1).join(", ")} & ${parts[parts.length - 1]}`;
}

// ─── Small reusable bits ──────────────────────────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  );
}

function ToggleButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={filterButtonVariants({ active })}
    >
      {children}
    </button>
  );
}

function RowControls({
  onUp,
  onDown,
  onDelete,
}: {
  onUp?: () => void;
  onDown?: () => void;
  onDelete: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      <ControlBtn label="Move up" disabled={!onUp} onClick={onUp}>
        ↑
      </ControlBtn>
      <ControlBtn label="Move down" disabled={!onDown} onClick={onDown}>
        ↓
      </ControlBtn>
      <ControlBtn label="Delete" onClick={onDelete} danger>
        ✕
      </ControlBtn>
    </span>
  );
}

function ControlBtn({
  children,
  onClick,
  disabled,
  label,
  danger,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  label: string;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "h-6 w-6 rounded text-xs flex items-center justify-center transition-colors disabled:opacity-30 font-normal",
        danger
          ? "text-destructive hover:bg-destructive/10"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}
