"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { LogoutButton } from "@/components/logout-button";
import type { Profile } from "@/types/database";

type Props = {
  trackerCampaignId: string | null;
  profile: Profile | null;
};

export function TopNav({ trackerCampaignId, profile }: Props) {
  const pathname = usePathname();

  const links = [
    { label: "Dashboard", href: "/dashboard", match: /^\/dashboard/ },
    {
      // Campaign Builder — visible to all; admin creates/configures, team views.
      // Also stays highlighted when navigating into /campaign-types/[id] (template editor).
      label: "Campaign Builder",
      href: "/campaign-builder",
      match: /^\/campaign-builder|^\/campaign-types/,
    },
    {
      label: "Work Tracker",
      href: trackerCampaignId ? `/campaigns/${trackerCampaignId}` : "/campaign-builder",
      match: /^\/campaigns\//,
    },
    { label: "Campaign Timeline", href: "/timeline", match: /^\/timeline/ },
  ];

  const initials =
    profile?.full_name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) ?? "?";

  return (
    <header className="h-16 shrink-0 border-b border-border bg-card flex items-center justify-between px-6">
      {/* ── Brand + Nav (left side) ────────────────────────────────────────── */}
      <div className="flex items-center gap-6">
        <nav className="flex items-center gap-1">
          {links.map(({ label, href, match }) => (
            <Link
              key={label}
              href={href}
              className={cn(
                "rounded px-4 py-1.5 text-sm font-semibold transition-colors",
                match.test(pathname)
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>

      {/* ── User + logout (right side) ────────────────────────────────────── */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-muted text-xs font-semibold text-foreground shrink-0">
            {initials}
          </div>
          <span className="hidden text-sm text-muted-foreground sm:block">
            {profile?.full_name ?? ""}
          </span>
        </div>
        <LogoutButton />
      </div>
    </header>
  );
}
