import { notFound } from "next/navigation";

import { getSessionProfile } from "@/lib/auth";
import {
  getPacingAdminConfig,
  getPacingTacticDetail,
} from "@/app/(protected)/pacing/actions";
import { PacingTacticDetailClient } from "@/components/pacing/pacing-tactic-detail-client";
import {
  PACING_VIEW_SLUGS,
  tacticSlugToName,
} from "@/lib/pacing/constants";

type Props = {
  params: Promise<{ viewSlug: string; tacticSlug: string }>;
};

export default async function PacingTacticDetailPage({ params }: Props) {
  const { viewSlug, tacticSlug } = await params;

  if (!PACING_VIEW_SLUGS.includes(viewSlug as (typeof PACING_VIEW_SLUGS)[number])) {
    notFound();
  }

  const tacticName = tacticSlugToName(tacticSlug);
  if (!tacticName) {
    notFound();
  }

  const [data, session, adminConfig] = await Promise.all([
    getPacingTacticDetail(viewSlug, tacticName),
    getSessionProfile(),
    getPacingAdminConfig(),
  ]);

  if (!data) {
    notFound();
  }

  const isAdmin = session?.profile.role === "admin";

  return (
    <PacingTacticDetailClient
      data={data}
      isAdmin={isAdmin}
      syncConfigured={adminConfig.configured}
      liveSyncEnabled={adminConfig.liveSyncEnabled}
    />
  );
}
