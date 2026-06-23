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

  return (
    <aside className="flex w-[168px] shrink-0 flex-col border-r bg-background">
      {/* ── Logo ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 px-4 py-5">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-foreground">
          <span className="text-[11px] font-bold text-background">CH</span>
        </div>
        <span className="text-sm font-semibold leading-none">Campaign Hub</span>
      </div>

      {/* ── Nav ───────────────────────────────────────────────────────────── */}
      <nav className="flex flex-1 flex-col gap-0.5 px-2 py-2">
        {[
          ...BASE_NAV,
          {
            label: "Tracker",
            href: trackerCampaignId ? `/campaigns/${trackerCampaignId}` : "/",
            icon: Target,
            match: /^\/campaigns\//,
          },
        ].map(({ label, href, icon: Icon, match }) => {
          const active = match.test(pathname);
          return (
            <Link
              key={label}
              href={href}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              )}
            >
              <Icon className="h-[15px] w-[15px] shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* ── User ──────────────────────────────────────────────────────────── */}
      <div className="flex items-center gap-2.5 border-t px-3 py-3.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
          {initials}
        </div>
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs font-medium leading-snug">
            {profile?.full_name ?? "User"}
          </span>
          <span className="truncate text-[11px] capitalize text-muted-foreground leading-snug">
            {profile?.role ?? ""}
          </span>
        </div>
      </div>
    </aside>
  );
}
