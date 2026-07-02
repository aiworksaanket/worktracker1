"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";
import { filterButtonVariants } from "@/components/ui/button";

function isCampaignBuilderTab(pathname: string): boolean {
  if (pathname === "/campaign-builder") return true;
  if (pathname.startsWith("/campaign-builder/nameplates")) return false;
  return pathname.startsWith("/campaign-builder/");
}

const tabs = [
  {
    label: "Campaign Builder",
    href: "/campaign-builder",
    isActive: isCampaignBuilderTab,
  },
  {
    label: "Nameplates List",
    href: "/campaign-builder/nameplates",
    isActive: (pathname: string) =>
      pathname === "/campaign-builder/nameplates" ||
      pathname.startsWith("/campaign-builder/nameplates/"),
  },
] as const;

export function CampaignBuilderNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap items-center gap-2">
      {tabs.map(({ label, href, isActive }) => {
        const active = isActive(pathname);
        return (
          <Link
            key={href}
            href={href}
            className={cn(filterButtonVariants({ active }))}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
