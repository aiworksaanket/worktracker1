import { TrackerNameplateCard, type NameplateGroup } from "@/components/tracker-nameplate-card";

export function PendingSection({
  groups,
  totalItems,
}: {
  groups: NameplateGroup[];
  totalItems: number;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between border-b pb-2">
        <h2 className="font-semibold">Pending</h2>
        <span className="text-sm text-muted-foreground">{totalItems} items</span>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
          No structures yet.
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
