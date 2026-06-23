import { LanguageCard } from "@/components/language-card";
import type { Language } from "@/types/database";

/**
 * Renders the active languages, or an empty state when there are none.
 * Data is fetched by the parent (server) and passed in. Reusable.
 */
export function LanguageList({ languages }: { languages: Language[] }) {
  if (languages.length === 0) {
    return (
      <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
        No languages yet.
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-4">
      {languages.map((language) => (
        <LanguageCard key={language.id} language={language} />
      ))}
    </div>
  );
}
