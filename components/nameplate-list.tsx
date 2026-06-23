import { NameplateCard } from "@/components/nameplate-card";
import type { Nameplate } from "@/types/database";

/**
 * Renders the active nameplates, or an empty state when there are none.
 * Data is fetched by the parent (server) and passed in. Reusable.
 */
export function NameplateList({ nameplates }: { nameplates: Nameplate[] }) {
  if (nameplates.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No nameplates yet.
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
      {nameplates.map((nameplate) => (
        <NameplateCard key={nameplate.id} nameplate={nameplate} />
      ))}
    </div>
  );
}
