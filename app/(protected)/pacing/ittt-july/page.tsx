import { getSessionProfile } from "@/lib/auth";
import { ITTT_JULY_VIEW_SLUG } from "@/lib/pacing/constants";
import {
  getPacingOverview,
  getPacingSyncStatus,
} from "@/app/(protected)/pacing/actions";
import { PacingOverviewClient } from "@/components/pacing/pacing-overview-client";
import { redirectIfPacingViewHidden } from "@/lib/pacing/visibility";

export default async function ItttJulyPacingPage() {
  await redirectIfPacingViewHidden(ITTT_JULY_VIEW_SLUG);

  const [data, session, syncStatus] = await Promise.all([
    getPacingOverview(ITTT_JULY_VIEW_SLUG),
    getSessionProfile(),
    getPacingSyncStatus(ITTT_JULY_VIEW_SLUG),
  ]);

  const isAdmin = session?.profile.role === "admin";

  return (
    <PacingOverviewClient
      data={data}
      isAdmin={isAdmin}
      syncStatus={syncStatus}
    />
  );
}
