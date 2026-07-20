"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Blocks,
  ChartLine,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  List,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { requestNavigation } from "@/lib/navigation-guard";
import type { SidebarNavData, SidebarSubItemData } from "@/lib/nav/sidebar-data";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/components/logout-button";
import type { Profile } from "@/types/database";

type Props = {
  profile: Profile | null;
  nav: SidebarNavData;
};

type SectionId =
  | "dashboard"
  | "pacing"
  | "tracker"
  | "timeline"
  | "builder";

type SectionDef = {
  id: SectionId;
  label: string;
  href: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  children: SidebarSubItemData[];
};

function isDashboardSubActive(
  item: SidebarSubItemData,
  pathname: string,
  typeParam: string | null
): boolean {
  if (pathname !== "/dashboard") return false;
  if (item.key === "overall") return !typeParam;
  return typeParam === item.key;
}

function isPacingSubActive(item: SidebarSubItemData, pathname: string): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function isTrackerSubActive(item: SidebarSubItemData, pathname: string): boolean {
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

function isTimelineSubActive(
  item: SidebarSubItemData,
  pathname: string,
  typeParam: string | null,
  fallbackTypeKey: string | null
): boolean {
  if (pathname !== "/timeline") return false;
  const activeType = typeParam ?? fallbackTypeKey;
  if (!activeType) return false;
  return activeType === item.key;
}

function isBuilderSubActive(item: SidebarSubItemData, pathname: string): boolean {
  if (item.key === "nameplates") {
    return (
      pathname === "/campaign-builder/nameplates" ||
      pathname.startsWith("/campaign-builder/nameplates/")
    );
  }
  if (pathname.startsWith("/campaign-builder/nameplates")) return false;
  return (
    pathname === "/campaign-builder" ||
    pathname.startsWith("/campaign-builder/") ||
    pathname.startsWith("/campaign-types")
  );
}

function buildSections(nav: SidebarNavData): SectionDef[] {
  return [
    {
      id: "dashboard",
      label: "Dashboard",
      href: "/dashboard",
      icon: LayoutDashboard,
      match: (p) => p === "/dashboard" || p.startsWith("/dashboard/"),
      children: nav.dashboard,
    },
    {
      id: "pacing",
      label: "Campaign Pacing",
      href: "/pacing",
      icon: Gauge,
      match: (p) => p === "/pacing" || p.startsWith("/pacing/"),
      children: nav.pacing,
    },
    {
      id: "tracker",
      label: "Tracker",
      // First campaign type in nav order (e.g. ITTT July), not globally newest.
      href: nav.tracker[0]?.href ?? "/tracker",
      icon: ClipboardList,
      match: (p) => p === "/tracker" || p.startsWith("/campaigns/"),
      children: nav.tracker,
    },
    {
      id: "timeline",
      label: "Campaign Timeline",
      href: "/timeline",
      icon: List,
      match: (p) => p === "/timeline" || p.startsWith("/timeline/"),
      children: nav.timeline,
    },
    {
      id: "builder",
      label: "Campaign Builder",
      href: "/campaign-builder",
      icon: Blocks,
      match: (p) =>
        p.startsWith("/campaign-builder") || p.startsWith("/campaign-types"),
      children: nav.builder,
    },
  ];
}

function isSubActive(
  sectionId: SectionId,
  item: SidebarSubItemData,
  pathname: string,
  typeParam: string | null,
  timelineFallbackKey: string | null
): boolean {
  switch (sectionId) {
    case "dashboard":
      return isDashboardSubActive(item, pathname, typeParam);
    case "pacing":
      return isPacingSubActive(item, pathname);
    case "tracker":
      return isTrackerSubActive(item, pathname);
    case "timeline":
      return isTimelineSubActive(item, pathname, typeParam, timelineFallbackKey);
    case "builder":
      return isBuilderSubActive(item, pathname);
  }
}

function SidebarNav({
  nav,
  pathname,
  typeParam,
  onNavigate,
}: {
  nav: SidebarNavData;
  pathname: string;
  typeParam: string | null;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const sections = useMemo(() => buildSections(nav), [nav]);

  const activeSectionId = useMemo(
    () => sections.find((s) => s.match(pathname))?.id ?? null,
    [sections, pathname]
  );

  const timelineFallbackKey = nav.timeline[0]?.key ?? null;

  const [expandedId, setExpandedId] = useState<SectionId | null>(
    activeSectionId
  );
  const [prevActiveSectionId, setPrevActiveSectionId] = useState(activeSectionId);
  if (activeSectionId !== prevActiveSectionId) {
    setPrevActiveSectionId(activeSectionId);
    setExpandedId(activeSectionId);
  }

  function navigateTo(href: string) {
    if (!requestNavigation(href)) return;
    onNavigate?.();
    router.push(href);
  }

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-0 py-2">
      {sections.map((section) => {
        const Icon = section.icon;
        const sectionActive = section.match(pathname);
        const expanded = expandedId === section.id;
        const hasChildren = section.children.length > 0;

        return (
          <div
            key={section.id}
            className="relative border-b border-[#e5e7eb] last:border-b-0"
          >
            {/* Active section left rail — matches reference sidebar marker */}
            {sectionActive ? (
              <span
                className="absolute top-2 bottom-2 left-0 z-10 w-[3px] rounded-r-sm bg-primary"
                aria-hidden
              />
            ) : null}

            <div className="px-3 py-1.5">
              <button
                type="button"
                onClick={() => {
                  if (expanded && sectionActive) {
                    setExpandedId(null);
                    return;
                  }
                  setExpandedId(section.id);
                  navigateTo(section.href);
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-[color,background-color] duration-150 ease-out",
                  sectionActive
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted/70"
                )}
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{section.label}</span>
              </button>

              {hasChildren && expanded ? (
                <ul className="relative ml-[1.35rem] mt-1 flex flex-col gap-0.5 border-l border-[#e5e7eb] py-1 pl-3">
                  {section.children.map((item) => {
                    const active = isSubActive(
                      section.id,
                      item,
                      pathname,
                      typeParam,
                      timelineFallbackKey
                    );
                    return (
                      <li key={`${section.id}-${item.key}`}>
                        <Link
                          href={item.href}
                          onClick={(e) => {
                            if (!requestNavigation(item.href)) {
                              e.preventDefault();
                              return;
                            }
                            setExpandedId(section.id);
                            onNavigate?.();
                          }}
                          className={cn(
                            "flex items-center gap-2.5 rounded-md py-1.5 pr-2 pl-0.5 text-sm transition-colors duration-150 ease-out",
                            active
                              ? "font-semibold text-primary"
                              : "font-medium uppercase tracking-wide text-[#9ca3af] hover:text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "size-[7px] shrink-0 rounded-full",
                              active ? "bg-primary" : "bg-[#d1d5db]"
                            )}
                            aria-hidden
                          />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function SidebarFooter({ profile }: { profile: Profile | null }) {
  const initials =
    profile?.full_name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) ?? "?";

  return (
    <div className="border-t border-[#e5e7eb] px-3 py-4">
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
  );
}

function SidebarBrand() {
  return (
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
  );
}

export function AppSidebar({ profile, nav }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const typeParam = searchParams.get("type");
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  return (
    <>
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 border-b border-border bg-card px-4 md:hidden">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          onClick={() => setMobileOpen((v) => !v)}
        >
          {mobileOpen ? <X className="size-4" /> : <Menu className="size-4" />}
        </Button>
        <div className="flex items-center gap-2">
          <ChartLine className="size-4 text-primary" strokeWidth={2} aria-hidden />
          <span className="text-base font-bold text-foreground">Work Tracker</span>
        </div>
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-foreground/20"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-64 flex-col border-r border-[#e5e7eb] bg-white shadow-lg">
            <div className="flex h-14 shrink-0 items-center border-b border-[#e5e7eb] px-4">
              <SidebarBrand />
            </div>
            <SidebarNav
              nav={nav}
              pathname={pathname}
              typeParam={typeParam}
              onNavigate={() => setMobileOpen(false)}
            />
            <SidebarFooter profile={profile} />
          </aside>
        </div>
      ) : null}

      <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-[#e5e7eb] bg-white md:flex">
        <div className="flex h-16 shrink-0 items-center justify-center border-b border-[#e5e7eb] px-3">
          <SidebarBrand />
        </div>
        <SidebarNav nav={nav} pathname={pathname} typeParam={typeParam} />
        <SidebarFooter profile={profile} />
      </aside>
    </>
  );
}
