"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";
import { LogoutButton } from "@/components/logout-button";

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

function StatCard({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="flex flex-col gap-1 min-w-[90px]">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-xl font-bold tabular-nums">{value}</span>
    </div>
  );
}

function ProgressBar({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "h-2 w-full rounded-full bg-muted overflow-hidden",
        className
      )}
    >
      <div
        className="h-full rounded-full bg-foreground transition-all duration-500"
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
        "flex flex-col gap-3 rounded-xl border p-5 text-left transition-all",
        selected
          ? "border-foreground bg-muted/30"
          : "bg-card hover:bg-muted/20"
      )}
    >
      <div className="flex items-center justify-between">
        <span className="font-semibold text-base">{region.name}</span>
        <span className="text-lg font-bold tabular-nums">{p}%</span>
      </div>
      <ProgressBar value={p} />
      <div className="flex gap-4 text-xs text-muted-foreground">
        <span>
          <span className="font-semibold text-foreground">{region.liveItems}</span>{" "}
          done
        </span>
        <span>
          <span className="font-semibold text-foreground">{pending}</span> pending
        </span>
      </div>
    </button>
  );
}

function TacticTable({ region }: { region: RegionSummary }) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b">
        <h2 className="font-semibold">Tactics in {region.name}</h2>
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/30">
            <th className="px-6 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Tactic
            </th>
            <th className="px-3 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Total
            </th>
            <th className="px-3 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Done
            </th>
            <th className="px-3 py-2.5 text-right text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Pending
            </th>
            <th className="px-6 py-2.5 text-left text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Progress
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {region.tactics.map((t) => {
            const p = calcPct(t.liveItems, t.totalItems);
            const pending = t.totalItems - t.liveItems;
            return (
              <tr key={t.id} className="hover:bg-muted/20 transition-colors">
                <td className="px-6 py-3 font-medium">{t.name}</td>
                <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">
                  {t.totalItems}
                </td>
                <td className="px-3 py-3 text-right tabular-nums font-medium">
                  {t.liveItems}
                </td>
                <td className="px-3 py-3 text-right tabular-nums font-medium text-muted-foreground">
                  {pending}
                </td>
                <td className="px-6 py-3">
                  <div className="flex items-center gap-2 min-w-[100px]">
                    <ProgressBar value={p} className="flex-1" />
                    <span className="text-xs tabular-nums w-9 text-right text-muted-foreground">
                      {p}%
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
          {region.tactics.length === 0 && (
            <tr>
              <td
                colSpan={5}
                className="px-6 py-8 text-center text-muted-foreground"
              >
                No tactics configured.
              </td>
            </tr>
          )}
        </tbody>
      </table>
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
    <div className="border-b last:border-b-0">
      <button
        onClick={onToggle}
        className="w-full flex items-center justify-between px-5 py-3.5 hover:bg-muted/40 transition-colors text-left"
      >
        <span className="font-semibold text-sm">{tactic.name}</span>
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
        <div className="px-5 pb-4">
          {tactic.pendingGroups.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              No pending items.
            </p>
          ) : (
            <div className="flex flex-col gap-3 pt-1">
              {tactic.pendingGroups.map((g) => (
                <div key={g.nameplate_id}>
                  <p className="text-sm font-medium text-foreground">
                    {g.nameplate_name}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {g.language_codes.join(" • ")}
                  </p>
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
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="px-6 py-4 border-b flex items-center justify-between">
        <h2 className="font-semibold">
          {region.name} &bull; Pending Items
        </h2>
        {totalPending === 0 && (
          <span className="text-xs text-muted-foreground">All done</span>
        )}
      </div>
      {totalPending === 0 ? (
        <div className="px-6 py-10 text-center text-muted-foreground text-sm">
          All items are completed for this region.
        </div>
      ) : (
        <div className="divide-y">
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
    <div className="min-h-screen bg-muted/20">
      {/* ── Sticky header ─────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-10 border-b bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-6">
            <span className="font-semibold">Dashboard</span>
            <Link
              href="/"
              className="text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              Campaigns
            </Link>
          </div>
          <LogoutButton />
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 flex flex-col gap-8">
        {/* ── Campaign type tabs ────────────────────────────────────────── */}
        <div className="flex gap-2">
          {campaignTypes.map((type) => (
            <Link
              key={type}
              href={{ pathname: "/dashboard", query: { type } }}
              className={cn(
                "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors",
                type === selectedType
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:bg-muted"
              )}
            >
              {type}
            </Link>
          ))}
        </div>

        {!campaign ? (
          <div className="rounded-xl border bg-card p-10 text-center text-muted-foreground">
            No campaign found for type <strong>{selectedType}</strong>.
          </div>
        ) : (
          <>
            {/* ── Overview card ──────────────────────────────────────────── */}
            <div className="rounded-xl border bg-card p-6 flex flex-col gap-4">
              <div>
                <h2 className="font-semibold text-lg">{campaign.name}</h2>
                <p className="text-sm text-muted-foreground">{selectedType} campaign</p>
              </div>
              <div className="flex flex-wrap gap-6">
                <StatCard label="Total" value={totalItems} />
                <StatCard label="Live" value={liveItems} />
                <StatCard label="Pending" value={pendingItems} />
                <StatCard label="Progress" value={`${overallPct}%`} />
              </div>
              <ProgressBar value={overallPct} />
            </div>

            {/* ── Region selector ────────────────────────────────────────── */}
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Select Region
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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

            {/* ── Bottom two-column section ───────────────────────────────── */}
            {currentRegion && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                <TacticTable region={currentRegion} />
                <PendingPanel key={currentRegion.name} region={currentRegion} />
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
