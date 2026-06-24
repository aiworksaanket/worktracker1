/** Small badge that displays a language code (e.g. CHS, FIL). */
export function LanguageChip({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center rounded bg-muted px-3.5 py-1.5 text-xs font-bold text-muted-foreground">
      {code}
    </span>
  );
}
