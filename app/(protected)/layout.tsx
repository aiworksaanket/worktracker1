import { redirect } from "next/navigation";

import { getSessionProfile } from "@/lib/auth";
import { AppSidebar } from "@/components/app-sidebar";
import { PageTransition } from "@/components/page-transition";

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

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar profile={profile} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        <PageTransition>{children}</PageTransition>
      </div>
    </div>
  );
}
