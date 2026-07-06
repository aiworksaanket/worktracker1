import { redirect } from "next/navigation";

/**
 * Legacy Structure Builder V2 route — retired.
 *
 * Campaign structure editing lives at /campaign-builder/[campaignId].
 * Bookmarks to this URL are forwarded to the Campaign Builder workspace.
 */
export default async function LegacyBuilderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/campaign-builder/${id}`);
}
