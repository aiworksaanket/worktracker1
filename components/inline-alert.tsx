import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type Variant = "info" | "warning" | "error" | "success";

type Props = {
  variant?: Variant;
  children: ReactNode;
  className?: string;
};

const VARIANT_CLASS: Record<Variant, string> = {
  info: "border-border bg-card text-foreground",
  warning: "border-amber-200 bg-amber-50 text-amber-800",
  error: "border-destructive/30 bg-destructive/5 text-destructive",
  success: "border-status-on/40 bg-status-on/10 text-foreground",
};

/** Compact inline status banner for dirty state, sync messages, and errors. */
export function InlineAlert({
  variant = "info",
  children,
  className,
}: Props) {
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-4 py-2.5 text-sm",
        VARIANT_CLASS[variant],
        className
      )}
    >
      {children}
    </div>
  );
}
