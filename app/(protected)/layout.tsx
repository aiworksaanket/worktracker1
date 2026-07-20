import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getSessionProfile } from "@/lib/auth";
import { loadSidebarNavData } from "@/lib/nav/sidebar-data";
import { AppSidebar } from "@/components/app-sidebar";
import { PageTransition } from "@/components/page-transition";
import { Toaster } from "@/components/ui/toaster";

/**
 * Protected layout for all authenticated app routes.
 *
 * Auth is resolved server-side here via `getSessionProfile()` (React `cache()`
 * per request). Child pages reuse the same cached session/profile without
 * duplicate `getUser()` or profile queries.
 *
 * The proxy already redirects unauthenticated requests, but we re-check here
 * as defense-in-depth for server rendering.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionProfile();

  if (!session) {
    redirect("/login");
  }

  const { profile } = session;
  const nav = await loadSidebarNavData();

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Suspense
        fallback={
          <aside className="hidden h-full w-60 shrink-0 border-r border-border bg-card md:block" />
        }
      >
        <AppSidebar profile={profile} nav={nav} />
      </Suspense>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto pt-14 md:pt-0">
        <PageTransition>{children}</PageTransition>
      </div>
      <Toaster />
    </div>
  );
}
