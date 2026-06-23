import { StructureCard, type StructureDisplay } from "@/components/structure-card";

export function StructureList({ structures }: { structures: StructureDisplay[] }) {
  if (structures.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No structures yet. Use the form above to add one.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {structures.map((s) => (
        <StructureCard key={s.id} structure={s} />
      ))}
    </div>
  );
}
