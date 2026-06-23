import { Card, CardContent } from "@/components/ui/card";
import type { Nameplate } from "@/types/database";

/**
 * Displays a single nameplate as a compact shadcn card (shows its name).
 * Presentational only and reused by `NameplateList`.
 */
export function NameplateCard({ nameplate }: { nameplate: Nameplate }) {
  return (
    <Card>
      <CardContent className="py-3 text-sm font-medium">
        {nameplate.name}
      </CardContent>
    </Card>
  );
}
