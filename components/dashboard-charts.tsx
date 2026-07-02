/**
 * Dashboard charts — hand-built SVG (no charting dependency).
 *
 * Pure presentational components that strictly use the app's existing token
 * palette (red / black / grey). They scale responsively via `viewBox`.
 */

import { cn } from "@/lib/utils";
import { fmtPct1, type TrendPoint } from "@/lib/dashboard-stats";

// ─── Donut ────────────────────────────────────────────────────────────────────

export type DonutSegment = {
  label: string;
  value: number;
  /** CSS colour (token var or literal). */
  color: string;
};

/**
 * Single donut chart. Renders up to N segments around a ring with a centred
 * label. The only donut on the Dashboard (per design).
 */
export function DonutChart({
  segments,
  centerTop,
  centerBottom,
  size = 180,
  stroke = 24,
  className,
}: {
  segments: DonutSegment[];
  centerTop: string;
  centerBottom: string;
  size?: number;
  stroke?: number;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const cx = size / 2;
  const cy = size / 2;
  const circumference = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + seg.value, 0);

  let offset = 0;
  const arcs =
    total > 0
      ? segments
          .filter((s) => s.value > 0)
          .map((seg, i) => {
            const frac = seg.value / total;
            const dash = frac * circumference;
            const el = (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={stroke}
                strokeDasharray={`${dash} ${circumference - dash}`}
                strokeDashoffset={-offset}
              />
            );
            offset += dash;
            return el;
          })
      : null;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className={cn(
        "aspect-square h-full w-full max-h-full max-w-full shrink-0",
        className
      )}
      style={{ maxWidth: size, maxHeight: "100%" }}
      role="img"
      aria-label={`${centerTop} ${centerBottom}`}
    >
      {/* Track */}
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="var(--muted)"
        strokeWidth={stroke}
      />
      {/* Segments, rotated so the first starts at 12 o'clock */}
      <g transform={`rotate(-90 ${cx} ${cy})`}>{arcs}</g>
      {/* Centre label */}
      <text
        x={cx}
        y={cy - 2}
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-foreground font-bold"
        style={{ fontSize: size * 0.16 }}
      >
        {centerTop}
      </text>
      <text
        x={cx}
        y={cy + size * 0.14}
        textAnchor="middle"
        dominantBaseline="middle"
        className="fill-muted-foreground"
        style={{ fontSize: size * 0.075, letterSpacing: "0.05em" }}
      >
        {centerBottom}
      </text>
    </svg>
  );
}

export function DonutLegend({
  segments,
  counts,
}: {
  segments: DonutSegment[];
  counts: { value: number; pctOfTotal: number }[];
}) {
  return (
    <ul className="flex min-w-0 flex-col gap-2.5">
      {segments.map((seg, i) => (
        <li
          key={seg.label}
          className="grid grid-cols-[0.625rem_minmax(0,1fr)_auto] items-center gap-x-2.5 text-sm leading-none"
        >
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: seg.color }}
          />
          <span className="truncate text-muted-foreground">{seg.label}</span>
          <span className="whitespace-nowrap text-right font-semibold tabular-nums text-foreground">
            {counts[i].value}{" "}
            <span className="font-normal text-muted-foreground">
              ({fmtPct1(counts[i].pctOfTotal)}%)
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

// ─── Line chart ────────────────────────────────────────────────────────────────

/** Round a max value up to a "nice" axis ceiling and a step. */
function niceScale(max: number): { ceil: number; step: number } {
  if (max <= 0) return { ceil: 10, step: 2 };
  const targetTicks = 6;
  const rawStep = max / targetTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const norm = rawStep / mag;
  const niceNorm = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  const step = niceNorm * mag;
  const ceil = Math.ceil(max / step) * step;
  return { ceil, step };
}

/**
 * Daily Go-Live trend line. X = dates, Y = ads moved Live. Responsive via
 * viewBox; value labels sit above each point.
 */
export function LineChart({
  points,
  className,
}: {
  points: TrendPoint[];
  className?: string;
}) {
  const W = 760;
  const H = 260;
  const padL = 40;
  const padR = 16;
  const padT = 28;
  const padB = 34;
  const innerW = W - padL - padR;
  const innerH = H - padT - padB;

  if (points.length === 0) {
    return (
      <div className="flex h-full min-h-[5rem] w-full items-center justify-center text-sm text-muted-foreground">
        No go-live activity yet.
      </div>
    );
  }

  const maxCount = Math.max(...points.map((p) => p.count), 0);
  const { ceil, step } = niceScale(maxCount);
  const ticks: number[] = [];
  for (let v = 0; v <= ceil; v += step) ticks.push(v);

  const n = points.length;
  const x = (i: number) =>
    padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
  const y = (v: number) => padT + innerH - (v / ceil) * innerH;

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${x(i)} ${y(p.count)}`)
    .join(" ");

  // Show every label when sparse; thin out when crowded.
  const labelEvery = n > 10 ? Math.ceil(n / 8) : 1;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      className={cn("h-full w-full max-h-full", className)}
      role="img"
      aria-label="Daily go-live trend"
    >
      {/* Y grid + ticks */}
      {ticks.map((t) => (
        <g key={t}>
          <line
            x1={padL}
            x2={W - padR}
            y1={y(t)}
            y2={y(t)}
            stroke="var(--border)"
            strokeOpacity={0.5}
            strokeWidth={1}
          />
          <text
            x={padL - 8}
            y={y(t)}
            textAnchor="end"
            dominantBaseline="middle"
            className="fill-muted-foreground"
            style={{ fontSize: 11 }}
          >
            {t}
          </text>
        </g>
      ))}

      {/* Line */}
      <path
        d={linePath}
        fill="none"
        stroke="var(--primary)"
        strokeWidth={2.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Points + value labels + x labels */}
      {points.map((p, i) => (
        <g key={p.day}>
          <circle cx={x(i)} cy={y(p.count)} r={3.5} fill="var(--primary)" />
          <text
            x={x(i)}
            y={y(p.count) - 10}
            textAnchor="middle"
            className="fill-foreground font-semibold"
            style={{ fontSize: 11 }}
          >
            {p.count}
          </text>
          {i % labelEvery === 0 && (
            <text
              x={x(i)}
              y={H - 12}
              textAnchor="middle"
              className="fill-muted-foreground"
              style={{ fontSize: 11 }}
            >
              {p.label}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
