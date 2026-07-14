import { getSessionProfile } from "@/lib/auth";
import { NEWCOMER_JULY_VIEW_SLUG } from "@/lib/pacing/constants";
import {
  getPacingAdminConfig,
  getPacingOverview,
} from "@/app/(protected)/pacing/actions";
import { PacingOverviewClient } from "@/components/pacing/pacing-overview-client";

export default async function NewcomerJulyPacingPage() {
  const [data, session, adminConfig] = await Promise.all([
    getPacingOverview(NEWCOMER_JULY_VIEW_SLUG),
    getSessionProfile(),
    getPacingAdminConfig(),
  ]);

  const isAdmin = session?.profile.role === "admin";

  return (
    <PacingOverviewClient
      data={data}
      isAdmin={isAdmin}
      syncConfigured={adminConfig.configured}
      liveSyncEnabled={adminConfig.liveSyncEnabled}
    />
  );
}
