import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/**
 * Resolved view of a single campaign_structures row,
 * enriched with tactic name + language codes + nameplate names.
 */
export type StructureDisplay = {
  id: string;
  tactic_name: string;
  region_name: string;
  language_codes: string[];
  nameplate_names: string[];
};

export function StructureCard({ structure }: { structure: StructureDisplay }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">
          {structure.tactic_name}{" "}
          <span className="text-muted-foreground font-normal">·</span>{" "}
          {structure.region_name}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 text-sm">
        <div>
          <span className="font-medium">Languages: </span>
          {structure.language_codes.length > 0
            ? structure.language_codes.join(", ")
            : <span className="text-muted-foreground">—</span>}
        </div>
        <div>
          <span className="font-medium">Nameplates: </span>
          {structure.nameplate_names.length > 0
            ? structure.nameplate_names.join(", ")
            : <span className="text-muted-foreground">—</span>}
        </div>
      </CardContent>
    </Card>
  );
}
