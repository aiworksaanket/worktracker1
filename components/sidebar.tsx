"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, FolderOpen, Target } from "lucide-react";

import { cn } from "@/lib/utils";
import type { Profile } from "@/types/database";

const BASE_NAV = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
    match: /^\/dashboard/,
  },
  {
    label: "Campaigns",
    href: "/",
    icon: FolderOpen,
    match: /^\/$/,
  },
] as const;

export function Sidebar({
  profile,
  trackerCampaignId,
}: {
  profile: Profile | null;
  trackerCampaignId?: string | null;
}) {
  const pathname = usePathname();

  const initials =
    profile?.full_name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) ?? "?";

  const navItems = [
    ...BASE_NAV,
    {
      label: "Tracker",
      href: trackerCampaignId ? `/campaigns/${trackerCampaignId}` : "/",
      icon: Target,
      match: /^\/campaigns\//,
    },
  ] as const;

  return (
    <aside className="group absolute left-0 top-0 z-30 flex h-full w-1 hover:w-[240px] flex-col border-r border-border bg-card transition-[width] duration-200 ease-in-out overflow-hidden">
      {/* ── Logo ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-3 px-3 py-5 mb-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-primary">
          <span className="text-[11px] font-bold text-primary-foreground">CH</span>
        </div>
        <div className="flex flex-col min-w-0 opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap">
          <span className="text-sm font-bold leading-tight text-foreground">Campaign Hub</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground leading-tight">Marketing Ops</span>
        </div>
      </div>

      {/* ── Nav ───────────────────────────────────────────────────────────── */}
      <nav className="flex flex-1 flex-col gap-0.5 px-1.5 py-1">
        {navItems.map(({ label, href, icon: Icon, match }) => {
          const active = match.test(pathname);
          return (
            <Link
              key={label}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-md px-2 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-sidebar-primary text-sidebar-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap overflow-hidden">
                {label}
              </span>
            </Link>
          );
        })}
      </nav>

      {/* ── User ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 border-t border-border px-1.5 py-3.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
          {initials}
        </div>
        <div className="flex min-w-0 flex-col opacity-0 group-hover:opacity-100 transition-opacity duration-150 whitespace-nowrap overflow-hidden">
          <span className="text-xs font-semibold leading-snug text-foreground">
            {profile?.full_name ?? "User"}
          </span>
          <span className="text-[11px] capitalize text-muted-foreground leading-snug">
            {profile?.role ?? ""}
          </span>
        </div>
      </div>
    </aside>
  );
}
