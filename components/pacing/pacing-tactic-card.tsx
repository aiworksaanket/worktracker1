"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { PacingBar, PacingPctText } from "@/components/pacing/pacing-bar";
import type { PacingTacticSummary } from "@/lib/pacing/types";

const CARD_CLASS =
  "flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card p-4 shadow-sm transition-[box-shadow,border-color] duration-150 hover:border-border hover:shadow-md lg:p-5";

type Props = {
  tactic: PacingTacticSummary;
  viewSlug: string;
  className?: string;
};

export function PacingTacticCard({ tactic, viewSlug, className }: Props) {
  const href = `/pacing/${viewSlug}/${tactic.tacticSlug}`;

  return (
    <Link href={href} className={cn(CARD_CLASS, "group", className)}>
      <div className="mb-4 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wide text-foreground">
          {tactic.tacticName === "Demand Gen" ? "Demand Gen" : tactic.tacticName}
        </h3>
        <span className="text-xs font-medium text-muted-foreground">
          {tactic.campaignCount} Campaign{tactic.campaignCount === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mb-1 grid grid-cols-[4.5rem_1fr_3.5rem] gap-x-3 gap-y-0.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
        <span>Region</span>
        <span className="col-span-2 text-right">Pacing (%)</span>
      </div>

      <ul className="min-h-0 flex-1 space-y-2.5">
        {tactic.regions.map((region) => (
          <li
            key={region.regionCode}
            className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-x-3"
          >
            <span className="text-sm font-semibold text-foreground">
              {region.regionCode}
            </span>
            <PacingBar pacingPct={region.pacingPct} />
            <PacingPctText pacingPct={region.pacingPct} className="text-right" />
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <span>
          {tactic.underCount} Under Pace{" "}
          <span className="mx-1 text-border">·</span> {tactic.onCount} On Pace{" "}
          <span className="mx-1 text-border">·</span> {tactic.overCount} Over Pace
        </span>
        <span className="inline-flex items-center gap-1 font-semibold text-foreground transition-colors group-hover:text-primary">
          View Details
          <ArrowRight className="size-3.5" strokeWidth={2} />
        </span>
      </div>
    </Link>
  );
}
