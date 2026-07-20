"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Copy, Info } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  buildPendingCreativeHierarchy,
  formatRegionCopyText,
  pendingCountForTactic,
  pendingTacticsForScope,
  subRegionPendingCount,
  type PendingCreativeDetail,
  type PendingCreativeRegion,
  type PendingCreativeSubRegion,
  type TypeRegionMeta,
} from "@/lib/pending-creative-requirements";

type Props = {
  scope: string;
  details: PendingCreativeDetail[];
  regionMeta: TypeRegionMeta[];
  regionOrder: string[];
};

const PENDING_TACTIC_ORDER = ["Display", "Demand Gen", "Social", "YouTube", "3P Tags"];

async function copyToClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Pending creatives copied");
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
    toast.success("Pending creatives copied");
  }
}

export function PendingCreativeRequirements({
  scope,
  details,
  regionMeta,
  regionOrder,
}: Props) {
  const tactics = useMemo(
    () => pendingTacticsForScope(details, scope, PENDING_TACTIC_ORDER),
    [details, scope]
  );

  const [activeTactic, setActiveTactic] = useState<string>("");
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [activeSubByRegion, setActiveSubByRegion] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    setActiveTactic(tactics[0] ?? "");
    setExpanded(new Set());
    setActiveSubByRegion({});
  }, [scope, tactics]);

  const effectiveTactic =
    activeTactic && tactics.includes(activeTactic)
      ? activeTactic
      : (tactics[0] ?? "");

  const regions = useMemo(
    () =>
      effectiveTactic
        ? buildPendingCreativeHierarchy(
            details,
            scope,
            effectiveTactic,
            regionMeta,
            regionOrder
          )
        : [],
    [details, scope, effectiveTactic, regionMeta, regionOrder]
  );

  function toggleRegion(region: PendingCreativeRegion) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(region.name)) {
        next.delete(region.name);
      } else {
        next.add(region.name);
        if (!activeSubByRegion[region.name] && region.subRegions[0]) {
          setActiveSubByRegion((subs) => ({
            ...subs,
            [region.name]: region.subRegions[0].name,
          }));
        }
      }
      return next;
    });
  }

  function handleCopyRegion(region: PendingCreativeRegion) {
    void copyToClipboard(formatRegionCopyText(region));
  }

  if (tactics.length === 0) {
    return (
      <section className="flex flex-col gap-2">
        <SectionHeader />
        <div className="rounded-lg border border-border bg-card px-6 py-10 text-center shadow-sm">
          <p className="text-sm text-muted-foreground">
            All creatives received for this campaign.
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader />

      {/* Tactic tiles — single row, equal width, compact height */}
      <div className="flex w-full flex-nowrap gap-1.5 overflow-x-auto md:gap-1.5">
        {tactics.map((tactic) => {
          const count = pendingCountForTactic(details, scope, tactic);
          const isActive = tactic === effectiveTactic;
          return (
            <button
              key={tactic}
              type="button"
              onClick={() => setActiveTactic(tactic)}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center justify-center rounded-lg border px-4 py-2 transition-all active:scale-[0.98]",
                isActive
                  ? "border-primary bg-primary text-primary-foreground shadow-[0_10px_15px_-3px_rgba(139,0,0,0.2),0_4px_6px_-4px_rgba(139,0,0,0.1)] border-b-4"
                  : "border-border bg-card text-muted-foreground hover:bg-muted/60"
              )}
            >
              <span
                className={cn(
                  "text-sm font-semibold leading-tight",
                  isActive ? "text-primary-foreground" : "text-foreground"
                )}
              >
                {tactic}
              </span>
              <span
                className={cn(
                  "mt-0.5 text-xs font-bold tabular-nums leading-tight",
                  isActive ? "text-primary-foreground/90" : "text-muted-foreground"
                )}
              >
                {count} Pending
              </span>
            </button>
          );
        })}
      </div>

      {/* Region accordions */}
      <div className="flex flex-col gap-3">
        {regions.map((region) => (
          <RegionAccordion
            key={region.name}
            region={region}
            isOpen={expanded.has(region.name)}
            activeSubName={activeSubByRegion[region.name] ?? ""}
            onToggle={() => toggleRegion(region)}
            onCopy={() => handleCopyRegion(region)}
            onSubRegionChange={(subName) =>
              setActiveSubByRegion((prev) => ({
                ...prev,
                [region.name]: subName,
              }))
            }
          />
        ))}
      </div>

      <footer className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-6 py-4">
        <Info className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.75} />
        <span className="text-sm text-muted-foreground">
          Only languages with pending creatives are shown.
        </span>
      </footer>
    </section>
  );
}

function SectionHeader() {
  return (
    <h2 className="text-xs font-bold uppercase tracking-widest text-foreground lg:text-sm">
      Pending Creative Requirements
    </h2>
  );
}

function RegionAccordion({
  region,
  isOpen,
  activeSubName,
  onToggle,
  onCopy,
  onSubRegionChange,
}: {
  region: PendingCreativeRegion;
  isOpen: boolean;
  activeSubName: string;
  onToggle: () => void;
  onCopy: () => void;
  onSubRegionChange: (subName: string) => void;
}) {
  const effectiveSub =
    region.subRegions.find((s) => s.name === activeSubName) ??
    region.subRegions[0] ??
    null;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-sm">
      <div
        role="button"
        tabIndex={0}
        onClick={onToggle}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onToggle();
          }
        }}
        className="flex cursor-pointer items-center justify-between gap-3 px-6 py-4 transition-colors hover:bg-muted/40"
      >
        <div className="flex min-w-0 items-center gap-4">
          <ChevronDown
            className={cn(
              "h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200",
              isOpen && "rotate-180"
            )}
          />
          <h3 className="truncate text-base font-semibold text-foreground">
            {region.name}
          </h3>
          <span
            className={cn(
              "shrink-0 rounded-full px-3 py-0.5 text-sm font-bold tabular-nums",
              region.pendingCount > 0
                ? "bg-status-pending text-primary"
                : "bg-muted text-muted-foreground"
            )}
          >
            {region.pendingCount} Pending
          </span>
        </div>
        <Button
          type="button"
          variant="outline"
          className="shrink-0 gap-1.5"
          onClick={(e) => {
            e.stopPropagation();
            onCopy();
          }}
        >
          <Copy className="h-4 w-4" />
          Copy Pending
        </Button>
      </div>

      {isOpen && (
        <div className="border-t border-border">
          {region.pendingCount === 0 ? (
            <p className="px-6 py-8 text-sm text-muted-foreground">
              All creatives received for this region.
            </p>
          ) : (
            <div className="flex min-h-[280px] flex-col md:flex-row">
              {region.subRegions.length > 1 && (
                <aside className="flex shrink-0 flex-row gap-2 overflow-x-auto border-b border-border bg-secondary/50 p-3 md:w-56 md:flex-col md:overflow-x-visible md:border-b-0 md:border-r">
                  {region.subRegions.map((sub) => (
                    <SubRegionNavItem
                      key={sub.name}
                      sub={sub}
                      isActive={effectiveSub?.name === sub.name}
                      onSelect={() => onSubRegionChange(sub.name)}
                    />
                  ))}
                </aside>
              )}
              <div className="min-w-0 flex-1 overflow-auto">
                {effectiveSub ? (
                  <NameplateTable sub={effectiveSub} />
                ) : (
                  <p className="px-6 py-8 text-sm text-muted-foreground">
                    No pending items in this region.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SubRegionNavItem({
  sub,
  isActive,
  onSelect,
}: {
  sub: PendingCreativeSubRegion;
  isActive: boolean;
  onSelect: () => void;
}) {
  const count = subRegionPendingCount(sub);

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex min-w-[7rem] flex-col items-start rounded-lg border px-4 py-3 text-left transition-all md:min-w-0",
        isActive
          ? "border-primary/30 bg-status-pending text-primary"
          : "border-transparent text-muted-foreground hover:bg-muted/80"
      )}
    >
      <span className="text-xs font-semibold uppercase tracking-wide">
        {sub.name}
      </span>
      <span className="mt-0.5 text-sm tabular-nums opacity-80">
        {count} Pending
      </span>
    </button>
  );
}

function NameplateTable({ sub }: { sub: PendingCreativeSubRegion }) {
  if (sub.nameplates.length === 0) {
    return (
      <p className="px-6 py-8 text-sm text-muted-foreground">
        All creatives received for this sub-region.
      </p>
    );
  }

  return (
    <table className="w-full border-collapse text-left">
      <thead>
        <tr className="sticky top-0 z-10 border-b border-border bg-card">
          <th className="w-1/2 px-6 py-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Nameplate
          </th>
          <th className="px-6 py-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Pending Languages
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border">
        {sub.nameplates.map((np) => (
          <tr
            key={np.name}
            className="transition-colors hover:bg-muted/30"
          >
            <td className="px-6 py-5 text-base font-semibold text-foreground">
              {np.name}
            </td>
            <td className="px-6 py-5">
              <div className="flex flex-wrap gap-1">
                {np.languages.map((code) => (
                  <span
                    key={code}
                    className="min-w-9 rounded border border-border bg-muted px-1.5 py-0.5 text-center text-[11px] font-semibold uppercase text-foreground"
                  >
                    {code}
                  </span>
                ))}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
