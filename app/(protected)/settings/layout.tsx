import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { SettingsNav } from "@/components/settings/settings-nav";
import { PageHeader } from "@/components/page-header";
import { getSessionProfile } from "@/lib/auth";

export default async function SettingsLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await getSessionProfile();
  if (!session) redirect("/login");
  if (session.profile.role !== "admin") {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        title="Settings"
        description="Configure each product area. Changes apply platform-wide for your team."
      />
      <div className="mx-auto flex max-w-[960px] flex-col gap-6 px-8 py-6 md:flex-row md:items-start md:gap-8">
        <SettingsNav />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
