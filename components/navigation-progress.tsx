"use client";

import { cn } from "@/lib/utils";
import { useLocationHref } from "@/lib/client-location";

type Props = {
  /** Full href currently being navigated to (pathname + search), or null. */
  pendingHref: string | null;
};

/**
 * Thin top progress bar shown while navigation is in flight.
 * Visibility is derived from pending vs live URL — no timers, no skeletons.
 */
export function NavigationProgress({ pendingHref }: Props) {
  const current = useLocationHref();
  const visible = pendingHref != null && pendingHref !== current;

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5 overflow-hidden bg-primary/15"
      role="progressbar"
      aria-valuetext="Navigating"
    >
      <div
        className={cn(
          "h-full w-1/3 bg-primary",
          "animate-[nav-progress_1.1s_ease-in-out_infinite]"
        )}
      />
    </div>
  );
}
