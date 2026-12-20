import { cn } from "cn";
import { useState } from "react";
import { TimeChart } from "../shared/charts";
import { formatPercent, plural } from "../shared/format";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/table/components/table";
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
  const sign = points > 0 ? "+" : points < 0 ? "−" : "";
  return (
    <span
      title="Second half of the period against the first half"
      className={cn(
        "rounded-md px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
        points > 0 && "bg-[var(--up-bg)] text-[var(--up)]",
        points < 0 && "bg-[var(--down-bg)] text-[var(--down)]",
        points === 0 && "bg-muted text-muted-foreground",
      )}
    >
      {sign}
      {Math.abs(points)} pts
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
    <div className="min-w-0">
      <Table className="table-fixed">
        <TableHeader>
          <TableRow>
            <TableHead scope="col" className="pr-1">
              Brand
            </TableHead>
            <TableHead scope="col" className="w-16 px-1 text-right @md:w-20">
              {metric === "visibility" ? "Visibility" : "Share"}
            </TableHead>
            <TableHead scope="col" className="w-[4.75rem] pl-1 text-right @md:w-[5.5rem]">
              Change
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {brands.map((brand) => {
            const value = metric === "visibility" ? (brand.visibility ?? 0) : brand.share;
            const delta = metric === "visibility" ? brand.visibilityDelta : brand.shareDelta;
            return (
              <TableRow key={brand.key}>
                <TableCell className="pr-1">
                  <label className="flex min-w-0 cursor-pointer items-center gap-2 @md:gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Show ${brand.brand} in the chart`}
                      checked={!hidden.has(brand.key)}
                      onChange={() => onToggle(brand.key)}
                      className="accent-primary size-3.5 shrink-0"
                    />
                    <span className="nv-swatch" style={{ background: brand.color }} />
                    <span className="truncate text-sm font-medium" title={brand.brand}>
                      {brand.brand}
                    </span>
                  </label>
                </TableCell>
                <TableCell className="px-1 text-right text-sm tabular-nums">{formatRate(value)}</TableCell>
                <TableCell className="pl-1 text-right">
                  <DeltaPill value={delta} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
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
      else if (next.size < model.brands.length - 1) next.add(key);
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
      <div className="grid gap-4 @2xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
        <div className="min-w-0">
          {chart.days.length > 1 ? (
            <TimeChart
              days={chart.days}
              variant="line"
              height={340}
              scale
              hiddenKeys={hidden}
              format={formatRate}
              label={metric === "visibility" ? "Visibility per brand per day" : "Share of voice per brand per day"}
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
          {plural(output.otherBrands.count, "more brand")} {output.otherBrands.count === 1 ? "has" : "share"} the
          remaining {formatPercent(output.otherBrands.share)} of mentions.
        </p>
      ) : null}
    </Shell>
  );
}

export default function GeoShareOfVoice() {
  return (
    <NotraView<Output>
      title="Share of voice"
      subtitle={(output) =>
        `${plural(output.totalMentions, "brand mention")} across ${plural(output.totalBrands, "brand")}`
      }
      isEmpty={(output) => !output.configured || output.totalMentions === 0}
      emptyMessage="No brand mentions yet."
      emptyHint="Add competitors and run a GEO scan."
    >
      {(output, theme, meta) => (
        <ShareOfVoiceBody output={output} model={buildShareOfVoiceModel(output, readTrend(meta), theme)} />
      )}
    </NotraView>
  );
}
