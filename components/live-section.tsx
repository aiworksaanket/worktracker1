import { TrackerNameplateCard, type NameplateGroup } from "@/components/tracker-nameplate-card";

export function LiveSection({
  groups,
  liveCount,
}: {
  groups: NameplateGroup[];
  liveCount: number;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-semibold">Live</h2>
        <span className="text-sm text-muted-foreground">{liveCount} items</span>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          Nothing live yet.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {groups.map((g) => (
            <TrackerNameplateCard key={g.nameplate_id} group={g} />
          ))}
        </div>
      )}
    </div>
  );
}
