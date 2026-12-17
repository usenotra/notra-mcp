import { TimeChart } from "../shared/charts";
import { pivot, topGroups } from "../shared/data";
import { formatCount, formatPercent, formatPeriod, plural, sumBy } from "../shared/format";
import { engineFamily, isAnswerEngine } from "../shared/engines";
import { Card, Kpis, NotraView } from "../shared/layout";
import { engineColor, pick, PRIMARY } from "../shared/palette";

type Output = {
  configured: boolean;
  points: { day: string; engine: string; checks: number; mentions: number; citations: number; visibility: number }[];
};

export default function GeoVisibilityTrend() {
  return (
    <NotraView<Output>
      title="AI visibility trend"
      subtitle={(output) => {
        const tracked = output.points.filter((point) => isAnswerEngine(point.engine));
        const engines = plural(new Set(tracked.map((point) => engineFamily(point.engine))).size, "answer engine");
        const period = formatPeriod([...new Set(tracked.map((point) => point.day))].sort());
        return period ? `${engines} · ${period}` : engines;
      }}
      isEmpty={(output) => !output.configured || !output.points.some((point) => isAnswerEngine(point.engine))}
      emptyMessage="No visibility checks yet."
      emptyHint="Run a GEO scan to start tracking."
    >
      {(output, theme) => {
        const tracked = output.points.filter((point) => isAnswerEngine(point.engine));
        const total = pivot(
          tracked,
          (point) => point.day,
          () => "all",
          (point) => point.mentions,
        );
        const engines = pivot(
          tracked,
          (point) => point.day,
          (point) => engineFamily(point.engine),
          (point) => point.mentions,
        );
        const checks = sumBy(tracked, (point) => point.checks);
        const mentions = sumBy(tracked, (point) => point.mentions);
        const half = Math.floor(total.days.length / 2);
        const values = total.groups.get("all") ?? [];
        const firstHalf = values.slice(0, half).reduce((sum, value) => sum + value, 0);
        const secondHalf = values.slice(values.length - half).reduce((sum, value) => sum + value, 0);
        return (
          <>
            <Kpis
              items={[
                {
                  label: "Mentions",
                  value: formatCount(mentions),
                  current: secondHalf,
                  previous: firstHalf,
                  note: "Second half of the period against the first half",
                },
                { label: "Checks", value: formatCount(checks) },
                { label: "Mention rate", value: formatPercent(checks ? mentions / checks : null) },
                { label: "Citations", value: formatCount(sumBy(tracked, (point) => point.citations)) },
              ]}
            />
            <Card title="Mentions per day">
              <TimeChart
                days={engines.days}
                series={[
                  { key: "all", label: "All engines", color: pick(PRIMARY, theme), values },
                  ...topGroups(engines.groups, 6).map(([engine, engineValues]) => ({
                    key: engine,
                    label: engine,
                    color: engineColor(engine, theme),
                    values: engineValues,
                  })),
                ]}
                variant="line"
                label="Mentions per day, all engines and the top six"
              />
            </Card>
          </>
        );
      }}
    </NotraView>
  );
}
