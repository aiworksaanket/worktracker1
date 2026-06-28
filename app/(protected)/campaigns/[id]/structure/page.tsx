import { redirect } from "next/navigation";

/**
 * V1 Structure Builder — retired.
 *
 * The template-driven V2 Structure Builder at /campaigns/[id]/builder is the
 * only supported builder going forward. All navigation that previously linked
 * here is updated to point to the V2 route. Any bookmarks to this URL are
 * transparently forwarded.
 */
export default async function LegacyStructurePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/campaigns/${id}/builder`);
}
