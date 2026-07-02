import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { AppSidebar } from "@/components/app-sidebar";
import type { Profile } from "@/types/database";

/**
 * Protected layout for all authenticated app routes.
 *
 * Auth is resolved server-side here (no Zustand for auth): we verify the
 * session and fetch the user's `profiles` row, then expose name/role to child
 * pages via React `cloneElement`-free context-less prop drilling is avoided by
 * re-fetching in pages when needed. For Part 1 the home page reads the profile
 * itself; this layout's job is purely to gate access.
 *
 * The proxy already redirects unauthenticated requests, but we re-check here
 * as defense-in-depth for server rendering.
 */
export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // Ensure a profile row exists; a logged-in user without a profile is a
  // misconfiguration (profiles are created manually alongside the auth user).
  // Prefer the latest campaign that has generated tracker items so that
  // creating an empty campaign never hijacks the Tracker nav link.
  const [{ data: profile }, { data: latestItemRow }, { data: latestCampaign }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single<Profile>(),
      supabase
        .from("campaign_tracker_items")
        .select("campaign_id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("campaigns")
        .select("id")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

  if (!profile) {
    // No profile -> treat as unauthorized for the app shell.
    redirect("/login");
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar
        profile={profile}
        trackerCampaignId={latestItemRow?.campaign_id ?? latestCampaign?.id ?? null}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
        {children}
      </div>
    </div>
  );
}
