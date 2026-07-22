"use client";

import { LocationSearchProvider } from "@/lib/client-location";
import { NavigationPendingProvider } from "@/components/navigation-pending";

/** Client shell so sidebar + page content share navigation + location state. */
export function ProtectedShell({ children }: { children: React.ReactNode }) {
  return (
    <NavigationPendingProvider>
      <LocationSearchProvider>{children}</LocationSearchProvider>
    </NavigationPendingProvider>
  );
}
