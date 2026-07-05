"use client";

import { cn } from "@/lib/utils";

type Props = {
  children: React.ReactNode;
  className?: string;
};

/** Fades Tracker content in after the route loading skeleton is replaced. */
export function TrackerPageEnter({ children, className }: Props) {
  return (
    <div className={cn("animate-tracker-enter min-h-0", className)}>{children}</div>
  );
}
