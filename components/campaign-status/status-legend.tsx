import { CAMPAIGN_STATUS_CELL_CLASS, CAMPAIGN_STATUS_LEGEND } from "@/lib/campaign-status";
import { cn } from "@/lib/utils";

/** Color legend on the Campaign Status page (horizontal chips). */
export function CampaignStatusLegend({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-sm",
        className
      )}
    >
      <p className="mb-3 text-xs font-semibold tracking-wide text-muted-foreground">
        Legend
      </p>
      <ul className="flex flex-wrap gap-3">
        {CAMPAIGN_STATUS_LEGEND.map((item) => (
          <li key={item.band} className="flex items-center gap-2 text-sm">
            <span
              className={cn(
                "inline-flex min-w-[4.5rem] items-center justify-center rounded border border-border/60 px-2 py-1 text-xs font-semibold",
                CAMPAIGN_STATUS_CELL_CLASS[item.band]
              )}
            >
              {item.label}
            </span>
            <span className="text-muted-foreground">{item.description}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
