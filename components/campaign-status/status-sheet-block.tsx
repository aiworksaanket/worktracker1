"use client";

import { useState } from "react";

import { CAMPAIGN_STATUS_CELL_CLASS } from "@/lib/campaign-status";
import type { CampaignStatusBlock, CampaignStatusCell } from "@/lib/campaign-status";
import { cn } from "@/lib/utils";

type Props = {
  block: CampaignStatusBlock;
  readOnly: boolean;
  onCellCommit: (
    cell: CampaignStatusCell,
    date: string | null
  ) => Promise<void>;
  className?: string;
};

/**
 * One Language × Nameplate grid styled like the client Google Sheet block.
 */
export function CampaignStatusSheetBlock({
  block,
  readOnly,
  onCellCommit,
  className,
}: Props) {
  if (block.nameplateColumns.length === 0 || block.languageRows.length === 0) {
    return null;
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-md border border-black/80 bg-white shadow-sm",
        className
      )}
    >
      <div className="bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
        {block.title}
      </div>
      <div className="overflow-x-auto">
        <table className="w-max min-w-full border-collapse text-sm">
          <thead>
            <tr className="bg-black text-white">
              <th className="border border-black/80 px-3 py-2 text-left text-xs font-semibold whitespace-nowrap">
                Language / Nameplate
              </th>
              {block.nameplateColumns.map((np) => (
                <th
                  key={np}
                  className="border border-black/80 px-3 py-2 text-center text-xs font-semibold whitespace-nowrap"
                >
                  {np}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.languageRows.map((lang) => (
              <tr key={lang}>
                <th className="border border-black/80 bg-white px-3 py-1.5 text-left text-xs font-bold text-foreground">
                  {lang}
                </th>
                {block.nameplateColumns.map((np) => {
                  const cell = block.cells[lang]?.[np];
                  return (
                    <td
                      key={`${lang}-${np}`}
                      className="border border-black/80 p-0 text-center"
                    >
                      {cell ? (
                        <StatusCellButton
                          cell={cell}
                          readOnly={readOnly || cell.itemIds.length === 0}
                          onCommit={onCellCommit}
                        />
                      ) : (
                        <span className="block px-2 py-1.5 text-xs text-muted-foreground">
                          —
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatusCellButton({
  cell,
  readOnly,
  onCommit,
}: {
  cell: CampaignStatusCell;
  readOnly: boolean;
  onCommit: (cell: CampaignStatusCell, date: string | null) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  async function handleChange(value: string) {
    setBusy(true);
    try {
      await onCommit(cell, value ? value : null);
    } finally {
      setBusy(false);
    }
  }

  // Invisible date input receives the click directly (valid user gesture).
  // Avoid input.showPicker() from a wrapper button — browsers throw NotAllowedError.
  return (
    <label
      className={cn(
        "relative flex w-full min-w-[4.5rem] items-center justify-center px-2 py-1.5 text-xs font-semibold tabular-nums transition-opacity",
        CAMPAIGN_STATUS_CELL_CLASS[cell.colorBand],
        !readOnly && !busy && "cursor-pointer hover:opacity-90",
        (readOnly || busy) && "cursor-default",
        busy && "opacity-60"
      )}
      title={
        readOnly
          ? cell.display
          : "Click to set live date · Shift+click to mark Pending"
      }
      onClick={(e) => {
        if (readOnly || busy) {
          e.preventDefault();
          return;
        }
        if (e.shiftKey) {
          e.preventDefault();
          void handleChange("");
        }
      }}
    >
      <span className="pointer-events-none">{cell.display}</span>
      {!readOnly ? (
        <input
          type="date"
          className="absolute inset-0 cursor-pointer opacity-0"
          disabled={busy}
          value={cell.goLiveDate ?? ""}
          onChange={(e) => {
            void handleChange(e.target.value);
          }}
          aria-label="Set live date"
        />
      ) : null}
    </label>
  );
}
