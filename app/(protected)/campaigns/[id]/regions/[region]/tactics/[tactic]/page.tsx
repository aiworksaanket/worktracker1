import { redirect } from "next/navigation";

/**
 * V1 Tactic Tracker page — retired.
 *
 * Tracker functionality is now consolidated inside the single-page
 * TrackerWorkspace at /campaigns/[id]. Redirect any existing bookmarks there.
 */
export default async function LegacyTacticTrackerPage({
  params,
}: {
  params: Promise<{ id: string; region: string; tactic: string }>;
}) {
  const { id } = await params;
  redirect(`/campaigns/${id}`);
}
