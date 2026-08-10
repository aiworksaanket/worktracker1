"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Blocks,
  ChartLine,
  ChevronDown,
  ClipboardList,
  Gauge,
  LayoutDashboard,
  List,
  Menu,
  Settings,
  Shield,
  Table2,
  X,
  type LucideIcon,
} from "lucide-react";

/**
 * Tracker submenu presentation.
 *
 * `false` (current): flat list — one nav item per campaign type (links to the
 * newest campaign of that type). Matches Dashboard submenu styling.
 * `true` (future): collapsible type folders with every campaign as a child.
 */
const TRACKER_NESTED_NAV = false;

import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { requestNavigation } from "@/lib/navigation-guard";
import {
  isSamePathQueryChange,
  useLocationHref,
  useLocationSearchParam,
  useShallowQueryNavigate,
} from "@/lib/client-location";
import type {
  SidebarCampaignGroup,
  SidebarNavData,
  SidebarSubItemData,
} from "@/lib/nav/sidebar-data";
import { Button } from "@/components/ui/button";
import { LogoutButton } from "@/components/logout-button";
import { NavigationProgress } from "@/components/navigation-progress";
import {
  normalizeNavHref,
  useNavigationPending,
} from "@/components/navigation-pending";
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
  | "campaign-status"
  | "builder"
  | "settings"
  | "administration";

type SectionDef = {
  id: SectionId;
  label: string;
  href: string;
  icon: LucideIcon;
  match: (pathname: string) => boolean;
  /** Flat children (dashboard, pacing, tracker-flat, builder, future admin). */
  children: SidebarSubItemData[];
  /**
   * Full type → campaigns tree for Tracker. Used when TRACKER_NESTED_NAV is
   * enabled; otherwise flattened into `children` for a Dashboard-style list.
   */
  campaignGroups?: SidebarCampaignGroup[];
};

/** Flat Tracker items: type name label → newest campaign href. */
function flatTrackerItems(
  groups: SidebarCampaignGroup[]
): SidebarSubItemData[] {
  return groups
    .filter((g) => g.campaigns.length > 0)
    .map((g) => ({
      label: g.typeName,
      href: g.campaigns[0].href,
      key: g.campaigns[0].id,
    }));
}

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

function isCampaignActive(campaignId: string, pathname: string): boolean {
  return (
    pathname === `/campaigns/${campaignId}` ||
    pathname.startsWith(`/campaigns/${campaignId}/`)
  );
}

function buildSections(
  nav: SidebarNavData,
  options?: { showSettings?: boolean }
): SectionDef[] {
  const firstCampaignHref =
    nav.campaignGroups.find((g) => g.campaigns.length > 0)?.campaigns[0]
      ?.href ?? "/tracker";

  const sections: SectionDef[] = [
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
      href: firstCampaignHref,
      icon: ClipboardList,
      match: (p) => p === "/tracker" || p.startsWith("/campaigns/"),
      children: TRACKER_NESTED_NAV
        ? []
        : flatTrackerItems(nav.campaignGroups),
      campaignGroups: TRACKER_NESTED_NAV ? nav.campaignGroups : undefined,
    },
    {
      id: "timeline",
      label: "Campaign Timeline",
      href: "/timeline",
      icon: List,
      match: (p) => p === "/timeline" || p.startsWith("/timeline/"),
      children: [],
    },
    {
      id: "campaign-status",
      label: "Campaign Status",
      href: "/campaign-status",
      icon: Table2,
      match: (p) =>
        p === "/campaign-status" || p.startsWith("/campaign-status/"),
      children: [],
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

  if (options?.showSettings) {
    sections.push({
      id: "settings",
      label: "Settings",
      href: "/settings/campaign-pacing",
      icon: Settings,
      match: (p) => p === "/settings" || p.startsWith("/settings/"),
      children: [],
    });
  }

  // Future Administration module — render only when nav data is populated.
  if (nav.administration.length > 0) {
    sections.push({
      id: "administration",
      label: "Administration",
      href: nav.administration[0]?.href ?? "/administration",
      icon: Shield,
      match: (p) =>
        p === "/administration" || p.startsWith("/administration/"),
      children: nav.administration,
    });
  }

  return sections;
}

function isFlatSubActive(
  sectionId: SectionId,
  item: SidebarSubItemData,
  pathname: string,
  typeParam: string | null
): boolean {
  switch (sectionId) {
    case "dashboard":
      return isDashboardSubActive(item, pathname, typeParam);
    case "pacing":
      return isPacingSubActive(item, pathname);
    case "tracker":
      return isCampaignActive(item.key, pathname);
    case "builder":
      return isBuilderSubActive(item, pathname);
    case "administration":
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    default:
      return false;
  }
}

function SidebarNav({
  nav,
  pathname,
  typeParam,
  currentHref,
  pendingHref,
  onPendingNavigate,
  onNavigate,
  showSettings = false,
}: {
  nav: SidebarNavData;
  pathname: string;
  typeParam: string | null;
  currentHref: string;
  pendingHref: string | null;
  onPendingNavigate: (href: string | null) => void;
  onNavigate?: () => void;
  showSettings?: boolean;
}) {
  const router = useRouter();
  const shallowNavigate = useShallowQueryNavigate();
  const sections = useMemo(
    () => buildSections(nav, { showSettings }),
    [nav, showSettings]
  );

  const activeSectionId = useMemo(
    () => sections.find((s) => s.match(pathname))?.id ?? null,
    [sections, pathname]
  );

  const activeCampaignType = useMemo(() => {
    for (const group of nav.campaignGroups) {
      if (group.campaigns.some((c) => isCampaignActive(c.id, pathname))) {
        return group.typeName;
      }
    }
    return null;
  }, [nav.campaignGroups, pathname]);

  const pendingPath = pendingHref?.split("?")[0] ?? null;

  const [expandedId, setExpandedId] = useState<SectionId | null>(
    activeSectionId
  );
  const [prevActiveSectionId, setPrevActiveSectionId] = useState(activeSectionId);
  if (activeSectionId !== prevActiveSectionId) {
    setPrevActiveSectionId(activeSectionId);
    setExpandedId(activeSectionId);
  }

  const [expandedTypes, setExpandedTypes] = useState<Set<string>>(() =>
    activeCampaignType ? new Set([activeCampaignType]) : new Set()
  );
  const [prevActiveCampaignType, setPrevActiveCampaignType] =
    useState(activeCampaignType);
  if (activeCampaignType !== prevActiveCampaignType) {
    setPrevActiveCampaignType(activeCampaignType);
    if (activeCampaignType) {
      setExpandedTypes((prev) => {
        if (prev.has(activeCampaignType)) return prev;
        const next = new Set(prev);
        next.add(activeCampaignType);
        return next;
      });
    }
  }

  function toggleType(typeName: string) {
    setExpandedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(typeName)) next.delete(typeName);
      else next.add(typeName);
      return next;
    });
  }

  function markPending(href: string) {
    const normalized = normalizeNavHref(href);
    if (normalized === currentHref) return;
    onPendingNavigate(normalized);
  }

  function navigateTo(href: string) {
    if (!requestNavigation(href)) return;
    const normalized = normalizeNavHref(href);

    if (isSamePathQueryChange(currentHref, normalized)) {
      markPending(normalized);
      onNavigate?.();
      requestAnimationFrame(() => {
        shallowNavigate(normalized);
      });
      return;
    }

    if (normalized === currentHref) return;
    markPending(normalized);
    onNavigate?.();
    router.push(href);
  }

  function onSubLinkClick(
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string,
    sectionId: SectionId
  ) {
    if (!requestNavigation(href)) {
      e.preventDefault();
      return;
    }
    const normalized = normalizeNavHref(href);
    const nextPath = normalized.split("?")[0];

    if (nextPath === pathname) {
      e.preventDefault();
      if (normalized === currentHref) return;
      markPending(normalized);
      setExpandedId(sectionId);
      onNavigate?.();
      requestAnimationFrame(() => {
        shallowNavigate(normalized);
      });
      return;
    }

    markPending(normalized);
    setExpandedId(sectionId);
    onNavigate?.();
  }

  return (
    <nav className="flex flex-1 flex-col overflow-y-auto px-0 py-2">
      {sections.map((section) => {
        const Icon = section.icon;
        const sectionPending =
          !!pendingPath && section.match(pendingPath);
        const sectionActive = section.match(pathname) || sectionPending;
        const expanded = expandedId === section.id;
        const hasFlatChildren = section.children.length > 0;
        const hasCampaignGroups =
          (section.campaignGroups?.length ?? 0) > 0;
        const hasChildren = hasFlatChildren || hasCampaignGroups;

        return (
          <div
            key={section.id}
            className="relative border-b border-[#e5e7eb] last:border-b-0"
          >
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
                  if (expanded && section.match(pathname) && !pendingHref) {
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
                    : "text-foreground hover:bg-muted/70",
                  sectionPending && "opacity-90"
                )}
                aria-busy={sectionPending || undefined}
                aria-expanded={hasChildren ? expanded : undefined}
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.75} />
                <span className="min-w-0 flex-1 truncate">{section.label}</span>
              </button>

              {hasFlatChildren && expanded ? (
                <ul className="relative ml-[1.35rem] mt-1 flex flex-col gap-0.5 border-l border-[#e5e7eb] py-1 pl-3">
                  {section.children.map((item) => {
                    const itemPending =
                      pendingHref === normalizeNavHref(item.href);
                    const active =
                      itemPending ||
                      isFlatSubActive(
                        section.id,
                        item,
                        pathname,
                        typeParam
                      );
                    return (
                      <li key={`${section.id}-${item.key}`}>
                        <Link
                          href={item.href}
                          onClick={(e) =>
                            onSubLinkClick(e, item.href, section.id)
                          }
                          className={cn(
                            "flex items-center gap-2.5 rounded-md py-1.5 pr-2 pl-0.5 text-sm transition-colors duration-150 ease-out",
                            active
                              ? "font-semibold text-primary"
                              : "font-medium text-[#9ca3af] hover:text-foreground"
                          )}
                          aria-busy={itemPending || undefined}
                        >
                          <span
                            className={cn(
                              "size-[7px] shrink-0 rounded-full",
                              active ? "bg-primary" : "bg-[#d1d5db]",
                              itemPending && "animate-pulse"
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

              {hasCampaignGroups && expanded ? (
                <div className="relative ml-[1.35rem] mt-1 flex flex-col gap-0.5 py-1 pl-3">
                  {section.campaignGroups!.map((group) => {
                    const typeOpen = expandedTypes.has(group.typeName);
                    const typeHasActive = group.campaigns.some((c) =>
                      isCampaignActive(c.id, pathname)
                    );

                    return (
                      <div key={group.typeName} className="flex flex-col">
                        <button
                          type="button"
                          onClick={() => toggleType(group.typeName)}
                          className={cn(
                            "flex w-full items-center gap-1.5 rounded-md py-1.5 pr-2 pl-0.5 text-left text-xs font-semibold tracking-wide transition-colors duration-150 ease-out",
                            typeHasActive
                              ? "text-primary"
                              : "text-muted-foreground hover:text-foreground"
                          )}
                          aria-expanded={typeOpen}
                        >
                          <ChevronDown
                            className={cn(
                              "size-3.5 shrink-0 transition-transform duration-150 ease-out motion-reduce:transition-none",
                              !typeOpen && "-rotate-90"
                            )}
                            strokeWidth={2}
                            aria-hidden
                          />
                          <span className="min-w-0 flex-1 truncate">
                            {group.typeName}
                          </span>
                        </button>

                        {typeOpen ? (
                          <ul className="flex flex-col gap-0.5 pl-5">
                            {group.campaigns.map((campaign) => {
                              const href = campaign.href;
                              const itemPending =
                                pendingHref === normalizeNavHref(href);
                              const active =
                                itemPending ||
                                isCampaignActive(campaign.id, pathname);
                              return (
                                <li key={campaign.id}>
                                  <Link
                                    href={href}
                                    onClick={(e) =>
                                      onSubLinkClick(e, href, section.id)
                                    }
                                    className={cn(
                                      "flex items-center gap-2.5 rounded-md py-1.5 pr-2 pl-0.5 text-sm transition-colors duration-150 ease-out",
                                      active
                                        ? "font-semibold text-primary"
                                        : "font-medium text-[#9ca3af] hover:text-foreground"
                                    )}
                                    aria-current={active ? "page" : undefined}
                                    aria-busy={itemPending || undefined}
                                  >
                                    <span
                                      className={cn(
                                        "size-[7px] shrink-0 rounded-full",
                                        active ? "bg-primary" : "bg-[#d1d5db]",
                                        itemPending && "animate-pulse"
                                      )}
                                      aria-hidden
                                    />
                                    <span className="truncate">
                                      {campaign.name}
                                    </span>
                                  </Link>
                                </li>
                              );
                            })}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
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
    <div className="flex min-w-0 items-center gap-2.5 whitespace-nowrap">
      <ChartLine
        className="size-5 shrink-0 text-primary"
        strokeWidth={2}
        aria-hidden="true"
      />
      <span className="truncate text-lg font-bold leading-none tracking-tight text-foreground">
        {APP_NAME}
      </span>
    </div>
  );
}

export function AppSidebar({ profile, nav }: Props) {
  const pathname = usePathname();
  const typeParam = useLocationSearchParam("type");
  const currentHref = useLocationHref();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { pendingHref, setPendingHref } = useNavigationPending();

  useEffect(() => {
    if (!pendingHref) return;
    if (currentHref === pendingHref) {
      setPendingHref(null);
    }
  }, [currentHref, pendingHref, setPendingHref]);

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
      <NavigationProgress pendingHref={pendingHref} />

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
          <span className="truncate text-sm font-bold tracking-tight text-foreground sm:text-base">
            {APP_NAME}
          </span>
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
              currentHref={currentHref}
              pendingHref={pendingHref}
              onPendingNavigate={setPendingHref}
              onNavigate={() => setMobileOpen(false)}
              showSettings={profile?.role === "admin"}
            />
            <SidebarFooter profile={profile} />
          </aside>
        </div>
      ) : null}

      <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-[#e5e7eb] bg-white md:flex">
        <div className="flex h-16 shrink-0 items-center justify-center border-b border-[#e5e7eb] px-3">
          <SidebarBrand />
        </div>
        <SidebarNav
          nav={nav}
          pathname={pathname}
          typeParam={typeParam}
          currentHref={currentHref}
          pendingHref={pendingHref}
          onPendingNavigate={setPendingHref}
          showSettings={profile?.role === "admin"}
        />
        <SidebarFooter profile={profile} />
      </aside>
    </>
  );
}
