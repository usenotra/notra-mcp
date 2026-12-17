import { BarList, TimeChart } from "./charts";
import { pivot } from "./data";
import { change, formatCount, formatPercent, titleCase } from "./format";
import { Card } from "./layout";
import { MUTED, pick, PRIMARY, REFERRAL, SECONDARY, type Theme } from "./palette";

export type VisitorType = "crawler" | "ai_referral" | "human" | "unknown";

export type TrafficSource = {
  source: string;
  visitorType: VisitorType;
  agent: string;
  visits: number;
  previousVisits?: number;
};

export type TrafficPoint = { day: string; visitorType: VisitorType; source: string; visits: number };

export const TYPE_LABELS: Record<VisitorType, string> = {
  crawler: "AI crawlers",
  ai_referral: "AI referrals",
  human: "People",
  unknown: "Unknown",
};

const TOP_SOURCES = 8;

export function typeColor(type: VisitorType, theme: Theme): string {
  if (type === "crawler") return pick(PRIMARY, theme);
  if (type === "ai_referral") return pick(REFERRAL, theme);
  if (type === "human") return pick(SECONDARY, theme);
  return pick(MUTED, theme);
}

export function TrafficCharts({
  points,
  sources,
  theme,
  totalSources,
}: {
  points: TrafficPoint[];
  sources: TrafficSource[];
  theme: Theme;
  totalSources?: number;
}) {
  const byType = pivot(
    points,
    (point) => point.day,
    (point) => point.visitorType,
    (point) => point.visits,
  );
  const types = (["crawler", "ai_referral", "human", "unknown"] as const).filter((type) => byType.groups.has(type));
  const top = [...sources].sort((a, b) => b.visits - a.visits).slice(0, TOP_SOURCES);
  const total = totalSources ?? sources.length;
  return (
    <>
      <Card title="Visits per day">
        <TimeChart
          days={byType.days}
          stacked
          label="Visits per day by visitor type"
          series={types.map((type) => ({
            key: type,
            label: TYPE_LABELS[type],
            color: typeColor(type, theme),
            values: byType.groups.get(type) ?? [],
          }))}
        />
      </Card>
      {top.length ? (
        <Card
          title="Top sources"
          readout={total > top.length ? `Top ${top.length} of ${formatCount(total)}` : undefined}
          footer="Bar colour shows the visitor type, as in the chart above."
        >
          <BarList
            label="Visits per source"
            rows={top.map((source) => {
              const changed = change(source.visits, source.previousVisits);
              return {
                key: `${source.source}-${source.agent}-${source.visitorType}`,
                label: source.agent || titleCase(source.source),
                detail: TYPE_LABELS[source.visitorType],
                value: source.visits,
                display:
                  changed === null || Math.abs(changed) < 0.005
                    ? formatCount(source.visits)
                    : `${formatCount(source.visits)} · ${changed > 0 ? "+" : "−"}${formatPercent(Math.abs(changed))}`,
                color: typeColor(source.visitorType, theme),
              };
            })}
          />
        </Card>
      ) : null}
    </>
  );
}
