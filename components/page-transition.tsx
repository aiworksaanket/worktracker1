"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

type Props = {
  children: React.ReactNode;
  className?: string;
};

/**
 * Replays a subtle enter animation on route change without remounting children
 * (avoids resetting in-page client state).
 */
export function PageTransition({ children, className }: Props) {
  const pathname = usePathname();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    el.classList.remove("animate-page-enter");
    void el.offsetWidth;
    el.classList.add("animate-page-enter");
  }, [pathname]);

  return (
    <div
      ref={ref}
      className={cn(
        "animate-page-enter flex min-h-0 min-w-0 flex-1 flex-col",
        className
      )}
    >
      {children}
    </div>
  );
}
