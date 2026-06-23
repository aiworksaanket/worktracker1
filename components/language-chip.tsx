/** Small badge that displays a language code (e.g. CHS, FIL). */
export function LanguageChip({ code }: { code: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
      {code}
    </span>
  );
}
