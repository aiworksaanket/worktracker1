import { redirect } from "next/navigation";

/**
 * The flat tracker route is retired. Region → Tactic navigation is now
 * the entry point. Redirect any existing bookmarks to the Campaign Detail.
 */
export default async function LegacyTrackerRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/campaigns/${id}`);
}
