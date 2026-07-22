"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useRouter } from "next/navigation";

import { requestNavigation } from "@/lib/navigation-guard";

type NavigationPendingContextValue = {
  pendingHref: string | null;
  setPendingHref: (href: string | null) => void;
};

const NavigationPendingContext =
  createContext<NavigationPendingContextValue | null>(null);

/** Normalize href for pending/active comparisons (path + search only). */
export function normalizeNavHref(href: string): string {
  if (href.startsWith("http")) {
    try {
      const u = new URL(href);
      return `${u.pathname}${u.search}`;
    } catch {
      return href;
    }
  }
  return href;
}

/**
 * Shares navigation pending state for the top progress bar.
 * Used for both cross-route navigations and same-path view switches (?type=).
 * Content stays mounted; only the thin progress bar reflects in-flight nav.
 */
export function NavigationPendingProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [pendingHref, setPendingHrefState] = useState<string | null>(null);

  const setPendingHref = useCallback((href: string | null) => {
    setPendingHrefState(href ? normalizeNavHref(href) : null);
  }, []);

  // Safety: clear stuck pending after a long navigation.
  useEffect(() => {
    if (!pendingHref) return;
    const t = window.setTimeout(() => setPendingHrefState(null), 12000);
    return () => window.clearTimeout(t);
  }, [pendingHref]);

  const value = useMemo(
    () => ({ pendingHref, setPendingHref }),
    [pendingHref, setPendingHref]
  );

  return (
    <NavigationPendingContext.Provider value={value}>
      {children}
    </NavigationPendingContext.Provider>
  );
}

export function useNavigationPending(): NavigationPendingContextValue {
  const ctx = useContext(NavigationPendingContext);
  if (!ctx) {
    return {
      pendingHref: null,
      setPendingHref: () => {},
    };
  }
  return ctx;
}

/**
 * Programmatic navigation that drives the same top progress bar as the sidebar.
 * Honors the unsaved-changes guard when registered (unless bypassGuard).
 */
export function useNavigateWithProgress() {
  const router = useRouter();
  const { setPendingHref } = useNavigationPending();

  return useCallback(
    (href: string, options?: { bypassGuard?: boolean }) => {
      if (!options?.bypassGuard && !requestNavigation(href)) return;
      setPendingHref(normalizeNavHref(href));
      router.push(href);
    },
    [router, setPendingHref]
  );
}
