import { LanguageChip } from "@/components/language-chip";

/**
 * One nameplate with its combined, deduplicated language codes.
 * Built from all campaign_structures that reference this nameplate.
 */
export type NameplateGroup = {
  nameplate_id: string;
  nameplate_name: string;
  language_codes: string[];
};

export function TrackerNameplateCard({ group }: { group: NameplateGroup }) {
  return (
    <div className="rounded-lg border bg-card p-4 flex flex-col gap-2">
      <p className="text-sm font-semibold">{group.nameplate_name}</p>
      {group.language_codes.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {group.language_codes.map((code) => (
            <LanguageChip key={code} code={code} />
          ))}
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">No languages assigned.</p>
      )}
    </div>
  );
}
