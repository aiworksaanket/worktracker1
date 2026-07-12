import {
  PACING_BAR_COLORS,
  PACING_ON_MAX,
  PACING_UNDER_MAX,
} from "@/lib/pacing/status";

export function PacingLegend() {
  const items = [
    {
      label: `Under Pace (<${PACING_UNDER_MAX}%)`,
      color: PACING_BAR_COLORS.under,
    },
    {
      label: `On Pace (${PACING_UNDER_MAX}% – ${PACING_ON_MAX}%)`,
      color: PACING_BAR_COLORS.on,
    },
    {
      label: `Over Pace (>${PACING_ON_MAX}%)`,
      color: PACING_BAR_COLORS.over,
    },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-6 rounded-lg border border-border bg-card px-4 py-3 text-xs font-medium text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-2">
          <span
            className="inline-block h-1 w-8 rounded-full"
            style={{ backgroundColor: item.color }}
            aria-hidden
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}
