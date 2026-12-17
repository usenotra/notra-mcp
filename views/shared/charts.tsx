import { cn } from "cn";
import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { formatCount, formatDay } from "./format";

export type Series = {
  key: string;
  label: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
};

const PAD = { top: 8, right: 8, bottom: 22, left: 40 };
const MAX_BAR_WIDTH = 28;
const TOOLTIP_ROWS = 8;

function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(Math.max(240, Math.round(element.clientWidth)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

function niceMax(value: number, whole: boolean): number {
  if (value <= 0) return whole ? 4 : 1;
  if (whole && value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const steps = whole ? [1, 2, 4, 6, 8, 10] : [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  const step = steps.find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

function niceMin(value: number, max: number): number {
  if (value <= 0) return 0;
  const step = niceMax((max - value) / 4 || max / 4, false) || 1;
  return Math.max(0, Math.floor(value / step) * step);
}

function tickIndexes(count: number, max = 6): number[] {
  if (count <= max) return Array.from({ length: count }, (_, index) => index);
  const step = (count - 1) / (max - 1);
  return Array.from({ length: max }, (_, index) => Math.round(index * step));
}

function Legend({
  series,
  hidden,
  onToggle,
}: {
  series: Series[];
  hidden: Set<string>;
  onToggle: (key: string) => void;
}) {
  if (series.length < 2) return null;
  return (
    <div className="nv-legend">
      {series.map((item) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={!hidden.has(item.key)}
          title={`${hidden.has(item.key) ? "Show" : "Hide"} ${item.label}`}
          onClick={() => onToggle(item.key)}
        >
          <span className="nv-swatch" style={{ background: item.color }} />
          <span className="nv-legend-label" title={item.label}>
            {item.label}
          </span>
        </button>
      ))}
    </div>
  );
}

export function TimeChart({
  days,
  series,
  height = 200,
  stacked = false,
  variant = "area",
  format = formatCount,
  hiddenKeys,
  scale = false,
  label,
}: {
  days: string[];
  series: Series[];
  height?: number;
  stacked?: boolean;
  variant?: "area" | "line" | "bar";
  format?: (value: number) => string;
  hiddenKeys?: ReadonlySet<string>;
  scale?: boolean;
  label?: string;
}) {
  const [ownHidden, setHidden] = useState<Set<string>>(new Set());
  const hidden = hiddenKeys ?? ownHidden;
  const [hoverIndex, setHover] = useState<number | null>(null);
  const hover = hoverIndex !== null && hoverIndex < days.length ? hoverIndex : null;
  const { ref, width: WIDTH } = useWidth();
  const visible = series.filter((item) => !hidden.has(item.key));
  const innerWidth = WIDTH - PAD.left - PAD.right;
  const innerHeight = height - PAD.top - PAD.bottom;
  // A single day has no line to draw: show it as bars, like the bar charts.
  const kind = days.length === 1 && variant !== "bar" ? "bar" : variant;
  const percent = format(0.5).endsWith("%");

  const stacks = useMemo(() => {
    const base = days.map(() => 0);
    return visible.map((item) => {
      const lower = [...base];
      const upper = item.values.map((value, index) => (stacked ? lower[index] : 0) + (value ?? 0));
      if (stacked) upper.forEach((value, index) => (base[index] = value));
      return { item, lower: stacked ? lower : days.map(() => 0), upper };
    });
  }, [days, visible, stacked]);

  const peak = Math.max(0, ...stacks.flatMap((stack) => stack.upper));
  const max = niceMax(peak, !percent);
  const drawn = stacks.flatMap(({ item, upper }) =>
    upper.filter((_, index) => kind !== "line" || item.values[index] != null),
  );
  const scaledMin = scale && kind === "line" && drawn.length ? niceMin(Math.min(...drawn), max) : 0;
  const min = scaledMin < max ? scaledMin : 0;
  const slot = innerWidth / Math.max(days.length, 1);
  const x = (index: number) =>
    kind === "bar"
      ? PAD.left + (index + 0.5) * slot
      : PAD.left + (days.length <= 1 ? innerWidth / 2 : (index / (days.length - 1)) * innerWidth);
  const y = (value: number) =>
    PAD.top + innerHeight - ((value - min) / Math.max(max - min, Number.EPSILON)) * innerHeight;

  const toggle = (key: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else if (next.size < series.length - 1) next.add(key);
      return next;
    });

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const ratio = (position - PAD.left) / innerWidth;
    const index = kind === "bar" ? Math.floor(ratio * days.length) : Math.round(ratio * Math.max(days.length - 1, 0));
    setHover(index >= 0 && index < days.length ? index : null);
  };

  const groupWidth = Math.min(slot * 0.7, MAX_BAR_WIDTH * (stacked ? 1 : Math.max(visible.length, 1)));
  const barWidth = Math.max(2, stacked ? groupWidth : groupWidth / Math.max(visible.length, 1));
  const empty = peak === 0;
  const tooltipRows = hover === null ? [] : visible;
  const shownRows =
    tooltipRows.length > TOOLTIP_ROWS
      ? [...tooltipRows].sort((a, b) => (b.values[hover!] ?? -1) - (a.values[hover!] ?? -1)).slice(0, TOOLTIP_ROWS)
      : tooltipRows;
  const summary = label ?? `${series.map((item) => item.label).join(", ")} by day`;

  return (
    <div className="nv-chart" ref={ref}>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-label={days.length ? `${summary}, ${formatDay(days[0])} to ${formatDay(days[days.length - 1])}` : summary}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={(event) => {
          if (event.pointerType === "mouse") setHover(null);
        }}
      >
        {[0, 0.5, 1].map((fraction) => {
          const tick = min + (max - min) * fraction;
          return (
            <g key={fraction}>
              <line className="nv-gridline" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(tick)} y2={y(tick)} />
              <text className="nv-axis" x={PAD.left - 6} y={y(tick) + 3} textAnchor="end">
                {format(tick)}
              </text>
            </g>
          );
        })}
        {tickIndexes(days.length, Math.max(2, Math.floor(innerWidth / 72))).map((index, position, ticks) => (
          <text
            key={index}
            className="nv-axis"
            x={x(index)}
            y={height - 6}
            textAnchor={
              kind !== "bar" && ticks.length > 1 && position === 0
                ? "start"
                : kind !== "bar" && ticks.length > 1 && position === ticks.length - 1
                  ? "end"
                  : "middle"
            }
          >
            {formatDay(days[index])}
          </text>
        ))}
        {stacks.map(({ item, lower, upper }, seriesIndex) => {
          if (kind === "bar") {
            return (
              <g key={item.key} fill={item.color}>
                {upper.map((value, index) => {
                  const offset = stacked ? 0 : (seriesIndex - (visible.length - 1) / 2) * barWidth;
                  const top = y(value);
                  const bottom = y(lower[index]);
                  return (
                    <rect
                      key={index}
                      x={x(index) - barWidth / 2 + offset}
                      y={top}
                      width={barWidth}
                      height={Math.max(0, bottom - top)}
                      rx={1.5}
                      opacity={hover === null || hover === index ? 1 : 0.55}
                    />
                  );
                })}
              </g>
            );
          }
          const points = upper
            .map((value, index) => [index, value] as const)
            .filter(([index]) => kind !== "line" || item.values[index] != null);
          const line = points
            .map(([index, value], position) => `${position === 0 ? "M" : "L"}${x(index)},${y(value)}`)
            .join("");
          const area =
            line +
            lower
              .map((value, index) => [index, value] as const)
              .reverse()
              .map(([index, value]) => `L${x(index)},${y(value)}`)
              .join("") +
            "Z";
          return (
            <g key={item.key}>
              {kind === "area" && !empty ? <path d={area} fill={item.color} opacity={stacked ? 0.35 : 0.14} /> : null}
              {empty && seriesIndex > 0 ? null : (
                <path
                  d={line}
                  fill="none"
                  stroke={empty ? "var(--border)" : item.color}
                  strokeWidth={1.75}
                  strokeDasharray={item.dashed ? "4 4" : undefined}
                  strokeLinejoin="round"
                />
              )}
              {points.length === 1 ? (
                <circle cx={x(points[0][0])} cy={y(points[0][1])} r={2.5} fill={item.color} />
              ) : null}
            </g>
          );
        })}
        {empty ? (
          <text className="nv-axis" x={PAD.left + innerWidth / 2} y={PAD.top + innerHeight / 2} textAnchor="middle">
            Nothing recorded in this period
          </text>
        ) : null}
        {hover !== null && kind !== "bar" ? (
          <g>
            <line className="nv-gridline" x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + innerHeight} />
            {stacks
              .filter(({ item }) => kind !== "line" || item.values[hover] != null)
              .map(({ item, upper }) => (
                <circle key={item.key} cx={x(hover)} cy={y(upper[hover])} r={3} fill={item.color} />
              ))}
          </g>
        ) : null}
      </svg>
      {hover !== null ? (
        <div
          className="nv-tooltip"
          style={{
            left: `${(x(hover) / WIDTH) * 100}%`,
            transform: x(hover) > WIDTH / 2 ? "translateX(calc(-100% - 8px))" : "translateX(8px)",
          }}
        >
          <div className="nv-tooltip-day">{formatDay(days[hover])}</div>
          {shownRows.map((item) => (
            <div className="nv-tooltip-row" key={item.key}>
              <span>
                <span className="nv-swatch" style={{ background: item.color }} />
                <span className="nv-tooltip-label">{item.label}</span>
              </span>
              <strong>{item.values[hover] == null && kind === "line" ? "–" : format(item.values[hover] ?? 0)}</strong>
            </div>
          ))}
          {tooltipRows.length > shownRows.length ? (
            <div className="nv-tooltip-day">{tooltipRows.length - shownRows.length} more</div>
          ) : null}
        </div>
      ) : null}
      {hiddenKeys ? null : <Legend series={series} hidden={ownHidden} onToggle={toggle} />}
    </div>
  );
}

export type BarRow = {
  key?: string;
  label: string;
  value: number;
  max?: number;
  display: string;
  color: string;
  detail?: string;
};

export function BarList({ rows, label }: { rows: BarRow[]; label?: string }) {
  const max = Math.max(...rows.map((row) => row.max ?? row.value), 1);
  return (
    <ul className="nv-list" aria-label={label}>
      {rows.map((row) => (
        <li className="nv-row" key={row.key ?? row.label}>
          <span className="nv-row-label" title={row.detail ? `${row.label} · ${row.detail}` : row.label}>
            <span className="nv-row-name" title={row.label}>
              {row.label}
            </span>
            {row.detail ? <span className="nv-row-detail">{row.detail}</span> : null}
          </span>
          <div className="nv-bar-track" aria-hidden>
            <div
              className={cn("nv-bar-fill", row.value > 0 && "nv-bar-fill-min")}
              style={{ width: `${(row.value / max) * 100}%`, background: row.color }}
            />
          </div>
          <span className="nv-row-value">{row.display}</span>
        </li>
      ))}
    </ul>
  );
}

export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total === 0) return <div className="nv-bar-track" />;
  return (
    <div className="nv-bar-track" role="img" aria-label={parts.map((part) => `${part.label} ${part.value}`).join(", ")}>
      {parts.map((part) => (
        <div
          key={part.label}
          className="nv-bar-fill"
          title={`${part.label}: ${part.value}`}
          style={{ width: `${(part.value / total) * 100}%`, background: part.color }}
        />
      ))}
    </div>
  );
}

function wrapLabel(label: string, width = 16): string[] {
  const lines: string[] = [];
  for (const word of label.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && `${last} ${word}`.length <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines.slice(0, 2);
}

export function Gauge({ value, label, color }: { value: number; label: string; color: string }) {
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <svg viewBox="0 0 160 160" role="img" aria-label={`${label} ${Math.round(clamped)} of 100`}>
      <circle cx={80} cy={80} r={radius} fill="none" stroke="var(--border)" strokeWidth={12} />
      {clamped > 0 ? (
        <circle
          cx={80}
          cy={80}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={12}
          strokeLinecap="round"
          strokeDasharray={`${(clamped / 100) * circumference} ${circumference}`}
          transform="rotate(-90 80 80)"
        />
      ) : null}
      <text x={80} y={84} textAnchor="middle" fontSize={32} fontWeight={600} fill="currentColor">
        {Math.round(clamped)}
      </text>
      <text x={80} y={106} textAnchor="middle" fontSize={11} className="nv-axis">
        {wrapLabel(label).map((line, index) => (
          <tspan key={line} x={80} dy={index ? 13 : 0}>
            {line}
          </tspan>
        ))}
      </text>
    </svg>
  );
}
