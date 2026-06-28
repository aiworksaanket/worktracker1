import { redirect } from "next/navigation";

/**
 * V1 Region navigation page — retired.
 *
 * Region and tactic selection now live inside the single-page TrackerWorkspace
 * at /campaigns/[id]. Redirect any existing bookmarks there.
 */
export default async function LegacyRegionPage({
  params,
}: {
  params: Promise<{ id: string; region: string }>;
}) {
  const { id } = await params;
  redirect(`/campaigns/${id}`);
}
