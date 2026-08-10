"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { SETTINGS_SECTIONS } from "@/lib/settings/sections";
import { cn } from "@/lib/utils";

/** Left nav for Settings subsections. */
export function SettingsNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Settings sections"
      className="w-full shrink-0 md:w-52"
    >
      <p className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground">
        Sections
      </p>
      <ul className="flex flex-col gap-1">
        {SETTINGS_SECTIONS.map((section) => {
          const active =
            pathname === section.href ||
            pathname.startsWith(`${section.href}/`);
          return (
            <li key={section.id}>
              <Link
                href={section.href}
                className={cn(
                  "block rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {section.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
