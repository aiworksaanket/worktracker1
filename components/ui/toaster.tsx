"use client";

import { Toaster as SonnerToaster } from "sonner";

export function Toaster() {
  return (
    <SonnerToaster
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            "border border-border bg-card text-foreground shadow-md font-sans",
          title: "text-sm font-semibold",
          description: "text-xs text-muted-foreground",
          success: "border-status-on/40",
          error: "border-destructive/40",
        },
      }}
    />
  );
}
