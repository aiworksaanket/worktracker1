import { cn } from "@/lib/utils";

type Props = {
  code: string;
  className?: string;
  interactive?: boolean;
};

/** Small badge that displays a language code (e.g. CHS, FIL). */
export function LanguageChip({ code, className, interactive = false }: Props) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded border border-transparent bg-muted px-3.5 py-1.5 text-xs font-bold text-muted-foreground transition-[color,background-color,border-color] duration-150",
        interactive &&
          "hover:border-border hover:bg-accent hover:text-foreground",
        className
      )}
    >
      {code}
    </span>
  );
}
