import {
  PACING_ON_MAX,
  PACING_UNDER_MAX,
} from "@/lib/pacing/status";

export function PacingLegend() {
  const items = [
    {
      label: `Under Pace (<${PACING_UNDER_MAX}%)`,
      swatch: "bg-status-under",
    },
    {
      label: `On Pace (${PACING_UNDER_MAX}% – ${PACING_ON_MAX}%)`,
      swatch: "bg-status-on",
    },
    {
      label: `Over Pace (>${PACING_ON_MAX}%)`,
      swatch: "bg-status-over",
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-2">
          <span
            className={`inline-block size-2.5 rounded-sm ${item.swatch}`}
            aria-hidden
          />
          {item.label}
        </span>
      ))}
    </div>
  );
}
