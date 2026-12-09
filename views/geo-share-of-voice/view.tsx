import { cn } from "cn";
import { useState } from "react";
import { TimeChart } from "../shared/charts";
import { formatCount, formatPercent } from "../shared/format";
import { NotraView, Shell } from "../shared/layout";
import { buildShareOfVoiceModel, readTrend, type BrandRow, type Metric, type Output } from "./model";

const METRICS: { value: Metric; label: string }[] = [
  { value: "visibility", label: "Visibility" },
  { value: "share", label: "Share of voice" },
];

function formatRate(value: number): string {
  return `${(Math.round(value * 1000) / 10).toFixed(1).replace(/\.0$/, "")}%`;
}

function DeltaPill({ value }: { value: number | null }) {
  if (value === null) return <span className="text-muted-foreground text-xs">–</span>;
  const points = Math.round(value * 100);
  const sign = points > 0 ? "+" : "";
  return (
    <span
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
        points > 0 && "bg-[var(--up)]/12 text-[var(--up)]",
        points < 0 && "bg-[var(--down)]/12 text-[var(--down)]",
        points === 0 && "bg-muted text-muted-foreground",
      )}
    >
      {sign}
      {points} pts
    </span>
  );
}

function MetricToggle({ metric, onChange }: { metric: Metric; onChange: (metric: Metric) => void }) {
  return (
    <div className="bg-muted inline-flex rounded-lg p-0.5" role="radiogroup" aria-label="Chart metric">
      {METRICS.map((item) => (
        <button
          key={item.value}
          type="button"
          role="radio"
          aria-checked={metric === item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
            metric === item.value ? "bg-table-card text-foreground shadow-sm" : "text-muted-foreground",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function BrandList({
  brands,
  metric,
  hidden,
  onToggle,
}: {
  brands: BrandRow[];
  metric: Metric;
  hidden: ReadonlySet<string>;
  onToggle: (key: string) => void;
}) {
  return (
    <div className="border-border min-w-0 overflow-hidden rounded-xl border">
      <div className="text-muted-foreground border-border grid h-9 grid-cols-[1rem_1.25rem_minmax(0,1fr)_auto_4rem] items-center gap-2 border-b px-3 text-[11px] font-medium">
        <span />
        <span>#</span>
        <span>Brand</span>
        <span className="text-right">{metric === "visibility" ? "Visibility" : "Share"}</span>
        <span className="text-right">Change</span>
      </div>
      <ul className="max-h-80 overflow-y-auto">
        {brands.map((brand, rank) => {
          const value = metric === "visibility" ? (brand.visibility ?? 0) : brand.share;
          const delta = metric === "visibility" ? brand.visibilityDelta : brand.shareDelta;
          return (
            <li
              key={brand.key}
              className="border-table-row-border grid h-10 grid-cols-[1rem_1.25rem_minmax(0,1fr)_auto_4rem] items-center gap-2 border-b px-3 text-sm last:border-b-0"
            >
              <input
                type="checkbox"
                aria-label={`Show ${brand.brand} in the chart`}
                checked={!hidden.has(brand.key)}
                onChange={() => onToggle(brand.key)}
                className="accent-primary size-3.5"
              />
              <span className="text-muted-foreground text-xs tabular-nums">{rank + 1}</span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="nv-swatch" style={{ background: brand.color }} />
                <span className="truncate">{brand.brand}</span>
              </span>
              <span className="text-right tabular-nums">{formatRate(value)}</span>
              <span className="text-right">
                <DeltaPill value={delta} />
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ShareOfVoiceBody({ output, model }: { output: Output; model: ReturnType<typeof buildShareOfVoiceModel> }) {
  const [selected, setSelected] = useState<Metric>("visibility");
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const metric: Metric = model.visibility ? selected : "share";
  const chart = metric === "visibility" && model.visibility ? model.visibility : model.share;
  const toggle = (key: string) =>
    setHidden((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <Shell className="@container p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium">
          {metric === "visibility" ? "Visibility over time" : "Share of voice over time"}
        </p>
        {model.visibility ? <MetricToggle metric={metric} onChange={setSelected} /> : null}
      </div>
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="min-w-0">
          {chart.days.length > 1 ? (
            <TimeChart
              days={chart.days}
              variant="line"
              height={340}
              scale
              hiddenKeys={hidden}
              format={formatRate}
              series={model.brands.map((brand) => ({
                key: brand.key,
                label: brand.brand,
                color: brand.color,
                values: chart.values.get(brand.key) ?? [],
              }))}
            />
          ) : (
            <p className="text-muted-foreground py-10 text-center text-xs">Not enough days of data for a trend yet.</p>
          )}
        </div>
        <BrandList brands={model.brands} metric={metric} hidden={hidden} onToggle={toggle} />
      </div>
      {output.otherBrands.count > 0 ? (
        <p className="text-muted-foreground mt-3 text-xs">
          {formatCount(output.otherBrands.count)} more brands share the remaining{" "}
          {formatPercent(output.otherBrands.share)} of mentions.
        </p>
      ) : null}
    </Shell>
  );
}

export default function GeoShareOfVoice() {
  return (
    <NotraView<Output>
      title="Share of voice"
      subtitle={(output) => `${formatCount(output.totalMentions)} brand mentions across ${output.totalBrands} brands`}
      isEmpty={(output) => !output.configured || output.totalMentions === 0}
      emptyMessage="No brand mentions yet. Add competitors and run a GEO scan."
    >
      {(output, theme, meta) => (
        <ShareOfVoiceBody output={output} model={buildShareOfVoiceModel(output, readTrend(meta), theme)} />
      )}
    </NotraView>
  );
}
