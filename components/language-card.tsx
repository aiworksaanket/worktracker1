import { Card, CardContent } from "@/components/ui/card";
import type { Language } from "@/types/database";

/**
 * Displays a single language as a compact shadcn card (shows its code).
 * Presentational only and reused by `LanguageList`.
 */
export function LanguageCard({ language }: { language: Language }) {
  return (
    <Card>
      <CardContent className="py-3 text-sm font-medium">
        {language.code}
      </CardContent>
    </Card>
  );
}
