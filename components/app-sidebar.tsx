"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChartLine,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  List,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { LogoutButton } from "@/components/logout-button";
import type { Profile } from "@/types/database";

type Props = {
  trackerCampaignId: string | null;
  profile: Profile | null;
};

const links = [
  {
    label: "Dashboard",
    href: "/dashboard",
    match: /^\/dashboard/,
    icon: LayoutDashboard,
  },
  {
    label: "Tracker",
    href: null as string | null,
    match: /^\/campaigns\//,
    icon: ClipboardList,
  },
  {
    label: "Campaign Builder",
    href: "/campaign-builder",
    match: /^\/campaign-builder|^\/campaign-types/,
    icon: LayoutGrid,
  },
  {
    label: "Campaign Timeline",
    href: "/timeline",
    match: /^\/timeline/,
    icon: List,
  },
] as const;

export function AppSidebar({ trackerCampaignId, profile }: Props) {
  const pathname = usePathname();

  const initials =
    profile?.full_name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) ?? "?";

  return (
    <aside className="flex h-full w-56 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-16 shrink-0 items-center justify-center border-b border-border px-3">
        <div className="flex items-center gap-2.5 whitespace-nowrap">
          <ChartLine
            className="size-5 shrink-0 text-primary"
            strokeWidth={2}
            aria-hidden="true"
          />
          <span className="text-xl font-bold leading-none text-foreground">
            Work Tracker
          </span>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1 px-3 py-4">
        {links.map(({ label, href, match, icon: Icon }) => {
          const resolvedHref =
            label === "Tracker"
              ? trackerCampaignId
                ? `/campaigns/${trackerCampaignId}`
                : "/campaign-builder"
              : href!;
          const active = match.test(pathname);

          return (
            <Link
              key={label}
              href={resolvedHref}
              className={cn(
                "flex items-center gap-3 rounded px-4 py-1.5 text-sm font-semibold transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={2} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border px-3 py-4">
        <div className="mb-3 flex items-center gap-2 rounded-md px-2 py-1.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground">
            {initials}
          </div>
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
            {profile?.full_name?.split(" ")[0] ?? "User"}
          </span>
        </div>
        <LogoutButton className="w-full justify-center" />
      </div>
    </aside>
  );
}
