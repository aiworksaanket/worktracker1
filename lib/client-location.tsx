"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";

import { normalizeNavHref } from "@/components/navigation-pending";

type LocationSearchContextValue = {
  /**
   * When non-null, overrides Next's search string for UI (including `""` for
   * no query). `null` means “follow useSearchParams / Next router”.
   */
  overrideSearch: string | null;
  setOverrideSearch: (search: string | null) => void;
};

const LocationSearchContext =
  createContext<LocationSearchContextValue | null>(null);

/**
 * Lets same-path ?type= switches update the URL via history.pushState without
 * triggering a Next.js RSC soft-navigation (which was remounting Suspense
 * fallbacks / skeletons after content was already ready).
 */
export function LocationSearchProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [overrideSearch, setOverrideSearch] = useState<string | null>(null);

  // Cross-route navigations: drop the override so Next search params win again.
  useEffect(() => {
    setOverrideSearch(null);
  }, [pathname]);

  // Browser back/forward after shallow pushes.
  useEffect(() => {
    function onPopState() {
      setOverrideSearch(window.location.search);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const value = useMemo(
    () => ({ overrideSearch, setOverrideSearch }),
    [overrideSearch]
  );

  return (
    <LocationSearchContext.Provider value={value}>
      {children}
    </LocationSearchContext.Provider>
  );
}

function useLocationSearchContext(): LocationSearchContextValue {
  const ctx = useContext(LocationSearchContext);
  if (!ctx) {
    return {
      overrideSearch: null,
      setOverrideSearch: () => {},
    };
  }
  return ctx;
}

/** Live pathname + search, including shallow (pushState) sub-page switches. */
export function useLocationHref(): string {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { overrideSearch } = useLocationSearchContext();

  const search =
    overrideSearch !== null
      ? overrideSearch
      : searchParams.toString().length > 0
        ? `?${searchParams.toString()}`
        : "";

  return `${pathname}${search}`;
}

/** Read one query param from shallow override or Next search params. */
export function useLocationSearchParam(key: string): string | null {
  const searchParams = useSearchParams();
  const { overrideSearch } = useLocationSearchContext();

  if (overrideSearch !== null) {
    const q = overrideSearch.startsWith("?")
      ? overrideSearch.slice(1)
      : overrideSearch;
    return new URLSearchParams(q).get(key);
  }
  return searchParams.get(key);
}

/**
 * Same-path query update without Next soft-navigation / loading skeletons.
 * Updates history + React override in the same turn so content can render.
 */
export function useShallowQueryNavigate() {
  const { setOverrideSearch } = useLocationSearchContext();

  return useCallback(
    (href: string) => {
      const normalized = normalizeNavHref(href);
      const url = new URL(normalized, window.location.origin);
      window.history.pushState(null, "", `${url.pathname}${url.search}`);
      setOverrideSearch(url.search);
    },
    [setOverrideSearch]
  );
}

/** True when both hrefs share a pathname but differ in search (sub-page switch). */
export function isSamePathQueryChange(currentHref: string, nextHref: string): boolean {
  const current = normalizeNavHref(currentHref);
  const next = normalizeNavHref(nextHref);
  const currentPath = current.split("?")[0];
  const nextPath = next.split("?")[0];
  return currentPath === nextPath && current !== next;
}
