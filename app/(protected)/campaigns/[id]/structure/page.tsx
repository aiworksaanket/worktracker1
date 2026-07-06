import { redirect } from "next/navigation";

/**
 * V1 Structure Builder route — retired.
 *
 * Campaign structure editing lives at /campaign-builder/[campaignId].
 * Bookmarks to this URL are forwarded directly to the Campaign Builder workspace.
 */
export default async function LegacyStructurePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/campaign-builder/${id}`);
}
