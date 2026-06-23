import Link from "next/link";
import { notFound } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

type StructureRow = {
  id: string;
  tactic_id: string;
  tactics: { name: string } | null;
};

export default async function RegionPage({
  params,
}: {
  params: Promise<{ id: string; region: string }>;
}) {
  const { id, region: regionParam } = await params;
  const region = decodeURIComponent(regionParam);

  const supabase = await createClient();

  const [{ data: campaign }, { data: structures }] = await Promise.all([
    supabase.from("campaigns").select("name").eq("id", id).single(),
    supabase
      .from("campaign_structures")
      .select("id, tactic_id, tactics(name)")
      .eq("campaign_id", id)
      .eq("region_name", region)
      .returns<StructureRow[]>(),
  ]);

  if (!campaign) notFound();

  // Deduplicate tactics (guard against any duplicate structures).
  const seen = new Set<string>();
  const tactics: { tacticId: string; name: string }[] = [];
  for (const s of structures ?? []) {
    const name = s.tactics?.name;
    if (name && !seen.has(name)) {
      seen.add(name);
      tactics.push({ tacticId: s.tactic_id, name });
    }
  }
  tactics.sort((a, b) => a.name.localeCompare(b.name));

  if (tactics.length === 0) notFound();

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 flex flex-col gap-8">
      <div className="flex flex-col gap-1">
        <Link
          href={`/campaigns/${id}`}
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          ← {campaign.name}
        </Link>
        <h1 className="text-2xl font-semibold">{region}</h1>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold">Tactics</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {tactics.map(({ tacticId, name }) => (
            <Link
              key={tacticId}
              href={`/campaigns/${id}/regions/${encodeURIComponent(region)}/tactics/${encodeURIComponent(name)}`}
              className="flex items-center justify-center rounded-xl border bg-card p-8 text-sm font-semibold hover:bg-muted transition-colors"
            >
              {name}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
