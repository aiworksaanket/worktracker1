"use client";

import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  formatStructureEntry,
  type StructureDiff,
} from "@/lib/campaign-status/structure-diff";

type Props = {
  diff: StructureDiff;
  isAdmin: boolean;
  isSyncing: boolean;
  onSyncStructure: () => void;
};

/**
 * Reviewable structure mismatch between Campaign Builder and the live sheet.
 * Non-destructive: applying a structure sync only adds/refreshes the app-owned
 * grid; unexpected sheet content is reported, never auto-deleted.
 */
export function StructureMismatchPanel({
  diff,
  isAdmin,
  isSyncing,
  onSyncStructure,
}: Props) {
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" />
        <div className="flex-1">
          <p className="text-sm font-semibold text-amber-900">
            Structure mismatch
          </p>
          <p className="mt-0.5 text-xs text-amber-800">
            The Google Sheet does not match the current Campaign Builder
            structure. Review the differences before syncing. Nothing is deleted
            automatically.
          </p>

          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <DiffList
              title={`Missing from sheet (${diff.missingFromSheet.length})`}
              entries={diff.missingFromSheet.map(formatStructureEntry)}
              emptyLabel="None"
            />
            <DiffList
              title={`Unexpected in sheet (${diff.unexpectedInSheet.length})`}
              entries={diff.unexpectedInSheet.map(formatStructureEntry)}
              emptyLabel="None"
            />
          </div>

          {isAdmin ? (
            <div className="mt-4">
              <Button
                type="button"
                size="sm"
                onClick={onSyncStructure}
                disabled={isSyncing}
              >
                {isSyncing ? "Syncing structure…" : "Sync Structure"}
              </Button>
              <p className="mt-1 text-[11px] text-amber-700">
                Adds missing worksheets and refreshes the status grid. Existing
                client content outside the grid is preserved.
              </p>
            </div>
          ) : (
            <p className="mt-4 text-[11px] text-amber-700">
              Ask an admin to sync the structure.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DiffList({
  title,
  entries,
  emptyLabel,
}: {
  title: string;
  entries: string[];
  emptyLabel: string;
}) {
  return (
    <div className="rounded-md border border-amber-200 bg-white/60 p-3">
      <p className="mb-2 text-xs font-semibold text-amber-900">{title}</p>
      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">{emptyLabel}</p>
      ) : (
        <ul className="max-h-48 space-y-1 overflow-y-auto">
          {entries.map((e) => (
            <li key={e} className="text-xs text-amber-900">
              {e}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
