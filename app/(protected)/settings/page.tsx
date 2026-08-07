import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardPacingSettings } from "@/components/settings/dashboard-pacing-settings";
import { PageHeader } from "@/components/page-header";
import { getSessionProfile } from "@/lib/auth";
import { listPacingViewsForSettings } from "@/lib/pacing/visibility";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Settings",
};

/**
 * Settings hub — Phase 1: Dashboard pacing visibility only.
 * Admin-only. Future sections (Tracker, Timeline, Users, …) plug in here.
 */
export default async function SettingsPage() {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  if (session.profile.role !== "admin") {
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const views = await listPacingViewsForSettings(supabase);

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Settings"
        description="Platform configuration. Phase 1 controls Dashboard pacing visibility."
      />
      <main className="mx-auto flex max-w-[720px] flex-col gap-6 px-8 py-6">
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="text-base font-bold text-foreground">Dashboard</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose which pacing views appear on the Dashboard and Campaign
              Pacing page. Turning a view OFF only hides it — sync and data are
              unchanged.
            </p>
          </div>
          <DashboardPacingSettings views={views} />
        </section>
      </main>
    </div>
  );
}
