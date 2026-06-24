"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

// ── Exported types (consumed by the server page) ──────────────────────────────

export type PendingGroup = {
  nameplate_id: string;
  nameplate_name: string;
  language_codes: string[];
};

export type TacticSummary = {
  id: string;
  name: string;
  totalItems: number;
  liveItems: number;
  pendingGroups: PendingGroup[];
};

export type RegionSummary = {
  name: string;
  tactics: TacticSummary[];
  totalItems: number;
  liveItems: number;
};

type Props = {
  campaignTypes: string[];
  selectedType: string;
  campaign: { id: string; name: string } | null;
  regions: RegionSummary[];
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function calcPct(live: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((live / total) * 100);
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ProgressBar({
  value,
  thin,
}: {
  value: number;
  thin?: boolean;
}) {
  return (
    <div className={cn("w-full rounded-full bg-muted overflow-hidden", thin ? "h-1" : "h-2")}>
      <div
        className="h-full rounded-full bg-primary transition-all duration-500"
        style={{ width: `${value}%` }}
      />
    </div>
  );
}

function RegionCard({
  region,
  selected,
  onClick,
}: {
  region: RegionSummary;
  selected: boolean;
  onClick: () => void;
}) {
  const p = calcPct(region.liveItems, region.totalItems);
  const pending = region.totalItems - region.liveItems;
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex flex-col gap-3 rounded-lg border p-6 text-left transition-all duration-200",
        selected
          ? "border-primary bg-card shadow-[0_4px_12px_rgba(0,0,0,0.05)]"
          : "border-border bg-card hover:border-primary hover:shadow-[0_4px_12px_rgba(0,0,0,0.05)]"
      )}
      style={{ transform: "translateY(0)" }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(-2px)"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.transform = "translateY(0)"; }}
    >
      <div className="flex items-center justify-between">
        <span className="text-base font-bold text-foreground">{region.name}</span>
        <span className="text-base font-bold tabular-nums text-foreground">{p}%</span>
      </div>
      <ProgressBar value={p} thin />
      <div className="flex gap-4 text-sm text-muted-foreground">
        <span>
          <strong className="text-foreground tabular-nums">{region.liveItems}</strong>{" "}done
        </span>
        <span>
          <strong className="text-foreground tabular-nums">{pending}</strong>{" "}pending
        </span>
      </div>
    </button>
  );
}

function TacticTable({ region }: { region: RegionSummary }) {
  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b border-border">
        <h2 className="text-base font-bold text-foreground">Tactics in {region.name}</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-secondary">
            <tr>
              <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Tactic</th>
              <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Total</th>
              <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Done</th>
              <th className="px-4 py-3 text-center text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Pending</th>
              <th className="px-6 py-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Progress</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {region.tactics.map((t) => {
              const p = calcPct(t.liveItems, t.totalItems);
              const pending = t.totalItems - t.liveItems;
              return (
                <tr key={t.id} className="hover:bg-secondary/50 transition-colors">
                  <td className="px-6 py-4 text-sm font-semibold text-foreground">{t.name}</td>
                  <td className="px-4 py-4 text-center font-mono text-sm tabular-nums text-foreground">{t.totalItems}</td>
                  <td className="px-4 py-4 text-center font-mono text-sm tabular-nums text-foreground">{t.liveItems}</td>
                  <td className="px-4 py-4 text-center font-mono text-sm tabular-nums text-muted-foreground">{pending}</td>
                  <td className="px-6 py-4 min-w-[140px]">
                    <div className="flex items-center gap-3">
                      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className="h-full bg-primary transition-all" style={{ width: `${p}%` }} />
                      </div>
                      <span className="font-mono text-xs tabular-nums text-muted-foreground w-8 text-right">{p}%</span>
                    </div>
                  </td>
                </tr>
              );
            })}
            {region.tactics.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-sm text-muted-foreground">
                  No tactics configured.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TacticSection({
  tactic,
  isOpen,
  onToggle,
}: {
  tactic: TacticSummary;
  isOpen: boolean;
  onToggle: () => void;
}) {
  const pendingCount = tactic.pendingGroups.reduce(
    (s, g) => s + g.language_codes.length,
    0
  );

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-secondary/50 transition-colors text-left"
      >
        <span className="text-sm font-semibold text-foreground">{tactic.name}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-muted-foreground">
            {pendingCount > 0 ? `${pendingCount} pending` : "All done"}
          </span>
          {isOpen ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {isOpen && (
        <div className="bg-secondary/30 px-6 pb-4">
          {tactic.pendingGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground py-3">No pending items.</p>
          ) : (
            <div className="flex flex-col divide-y divide-border/50">
              {tactic.pendingGroups.map((g) => (
                <div key={g.nameplate_id} className="py-3">
                  <p className="text-sm font-semibold text-foreground mb-1.5">{g.nameplate_name}</p>
                  <div className="flex flex-wrap gap-1">
                    {g.language_codes.map((code) => (
                      <span
                        key={code}
                        className="inline-flex items-center rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PendingPanel({ region }: { region: RegionSummary }) {
  const [openIds, setOpenIds] = useState<Set<string>>(
    () => new Set(region.tactics[0] ? [region.tactics[0].id] : [])
  );

  const totalPending = region.tactics.reduce(
    (s, t) => s + t.pendingGroups.reduce((ss, g) => ss + g.language_codes.length, 0),
    0
  );

  function toggle(id: string) {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <h2 className="text-base font-bold text-foreground">
          {region.name} &bull; Pending Items
        </h2>
        {totalPending === 0 && (
          <span className="text-xs text-muted-foreground">All done</span>
        )}
      </div>
      {totalPending === 0 ? (
        <div className="px-6 py-10 text-center text-sm text-muted-foreground">
          All items are completed for this region.
        </div>
      ) : (
        <div className="divide-y divide-border">
          {region.tactics.map((t) => (
            <TacticSection
              key={t.id}
              tactic={t}
              isOpen={openIds.has(t.id)}
              onToggle={() => toggle(t.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────────────────

export function DashboardClient({
  campaignTypes,
  selectedType,
  campaign,
  regions,
}: Props) {
  const [selectedRegion, setSelectedRegion] = useState<string>(
    () => regions[0]?.name ?? ""
  );

  const currentRegion = useMemo(
    () => regions.find((r) => r.name === selectedRegion) ?? regions[0] ?? null,
    [regions, selectedRegion]
  );

  function handleRegionSelect(regionName: string) {
    setSelectedRegion(regionName);
  }

  const totalItems = regions.reduce((s, r) => s + r.totalItems, 0);
  const liveItems = regions.reduce((s, r) => s + r.liveItems, 0);
  const pendingItems = totalItems - liveItems;
  const overallPct = calcPct(liveItems, totalItems);

  return (
    <div className="min-h-screen bg-background">
      <main className="mx-auto max-w-[1440px] px-8 py-8 flex flex-col gap-10">

        {/* ── Campaign type filter ───────────────────────────────────────── */}
        <div className="flex gap-2">
          {campaignTypes.map((type) => (
            <Link
              key={type}
              href={{ pathname: "/dashboard", query: { type } }}
              className={cn(
                "rounded px-4 py-1.5 text-sm font-semibold transition-colors",
                type === selectedType
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {type}
            </Link>
          ))}
        </div>

        {!campaign ? (
          <div className="rounded-lg border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No campaign found for type <strong>{selectedType}</strong>.
          </div>
        ) : (
          <>
            {/* ── Overview card ──────────────────────────────────────────── */}
            <section className="rounded-lg border border-border bg-card p-10">
              <div className="grid grid-cols-12 gap-6 items-end">
                <div className="col-span-12 lg:col-span-6 flex flex-col gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                    {selectedType} Overview
                  </span>
                  <h3 className="text-xl font-bold text-primary">{campaign.name}</h3>
                  <p className="text-sm text-muted-foreground">Overall progress across all regions and tactics</p>
                </div>
                <div className="col-span-12 lg:col-span-6 grid grid-cols-4 gap-4 text-right">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground block mb-1">Total Items</span>
                    <span className="text-4xl font-bold tabular-nums text-foreground leading-none">{totalItems}</span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground block mb-1">Done Items</span>
                    <span className="text-4xl font-bold tabular-nums text-foreground leading-none">{liveItems}</span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground block mb-1">Pending Items</span>
                    <span className="text-4xl font-bold tabular-nums text-foreground leading-none">{pendingItems}</span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground block mb-1">Progress</span>
                    <span className="text-4xl font-bold tabular-nums text-foreground leading-none">{overallPct}%</span>
                  </div>
                </div>
              </div>
              <div className="mt-10 w-full h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-700"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
              <div className="flex justify-end mt-1.5">
                <span className="font-mono text-xs tabular-nums text-muted-foreground">{overallPct}%</span>
              </div>
            </section>

            {/* ── Region selector ────────────────────────────────────────── */}
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground block mb-4">
                Select Region
              </span>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {regions.map((r) => (
                  <RegionCard
                    key={r.name}
                    region={r}
                    selected={r.name === selectedRegion}
                    onClick={() => handleRegionSelect(r.name)}
                  />
                ))}
                {regions.length === 0 && (
                  <p className="text-sm text-muted-foreground col-span-3">
                    No regions configured.
                  </p>
                )}
              </div>
            </div>

            {/* ── Tactics table + Pending panel ──────────────────────────── */}
            {currentRegion && (
              <div className="grid grid-cols-12 gap-6 items-start">
                <div className="col-span-12 lg:col-span-8">
                  <TacticTable region={currentRegion} />
                </div>
                <div className="col-span-12 lg:col-span-4">
                  <PendingPanel key={currentRegion.name} region={currentRegion} />
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
