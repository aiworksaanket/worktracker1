"use client";

import { CAMPAIGN_STATUS_CELL_CLASS } from "@/lib/campaign-status";
import type { CampaignStatusBlock, CampaignStatusCell } from "@/lib/campaign-status";
import { cn } from "@/lib/utils";

type Props = {
  block: CampaignStatusBlock;
  className?: string;
};

/**
 * One Language × Nameplate grid styled like the client Google Sheet block.
 * Read-only — dates are edited in Tracker only.
 */
export function CampaignStatusSheetBlock({ block, className }: Props) {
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
                        <StatusCell cell={cell} />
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

function StatusCell({ cell }: { cell: CampaignStatusCell }) {
  return (
    <span
      className={cn(
        "flex w-full min-w-[4.5rem] cursor-default items-center justify-center px-2 py-1.5 text-xs font-semibold tabular-nums",
        CAMPAIGN_STATUS_CELL_CLASS[cell.colorBand]
      )}
      title={cell.display}
    >
      {cell.display}
    </span>
  );
}
