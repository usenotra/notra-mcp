import { SplitBar, TimeChart } from "../shared/charts";
import { formatPercent, plural } from "../shared/format";
import { engineFamily, isAnswerEngine } from "../shared/engines";
import { Card, Kpis, NotraView } from "../shared/layout";
import { SENTIMENT } from "../shared/palette";

type Counts = {
  mentions: number;
  positive: number;
  neutral: number;
  negative: number;
  score: number | null;
  positiveShare: number | null;
  negativeShare: number | null;
  classificationCoverage: number | null;
};

type Output = {
  configured: boolean;
  summary: Counts;
  engines: (Counts & { engine: string })[];
  points: (Counts & { day: string })[];
  comparison?: { summary: Counts } | null;
};

function groupEngines(rows: Output["engines"]) {
  const products = new Map<
    string,
    {
      engine: string;
      mentions: number;
      positive: number;
      neutral: number;
      negative: number;
      scored: number;
      weighted: number;
    }
  >();
  for (const row of rows) {
    const product = engineFamily(row.engine);
    const total = products.get(product) ?? {
      engine: product,
      mentions: 0,
      positive: 0,
      neutral: 0,
      negative: 0,
      scored: 0,
      weighted: 0,
    };
    total.mentions += row.mentions;
    total.positive += row.positive;
    total.neutral += row.neutral;
    total.negative += row.negative;
    if (row.score !== null) {
      const classified = row.positive + row.neutral + row.negative || row.mentions;
      total.scored += classified;
      total.weighted += row.score * classified;
    }
    products.set(product, total);
  }
  return [...products.values()].map((total) => ({
    ...total,
    score: total.scored ? total.weighted / total.scored : null,
  }));
}

export default function GeoSentiment() {
  return (
    <NotraView<Output>
      title="Brand sentiment"
      subtitle={(output) => `${plural(output.summary.mentions, "mention")} classified`}
      isEmpty={(output) => !output.configured || output.summary.mentions === 0}
      emptyMessage="No classified mentions yet."
      emptyHint="Sentiment appears once answer engines mention your brand."
    >
      {(output, theme) => {
        const points = [...output.points].sort((a, b) => a.day.localeCompare(b.day));
        const previous = output.comparison?.summary;
        const engines = groupEngines(output.engines.filter((engine) => isAnswerEngine(engine.engine)))
          .filter((engine) => engine.mentions > 0)
          .sort((a, b) => b.mentions - a.mentions);
        const parts = (counts: Pick<Counts, "positive" | "neutral" | "negative">) => [
          { label: "Positive", value: counts.positive, color: SENTIMENT.positive[theme] },
          { label: "Neutral", value: counts.neutral, color: SENTIMENT.neutral[theme] },
          { label: "Negative", value: counts.negative, color: SENTIMENT.negative[theme] },
        ];
        return (
          <>
            <Kpis
              items={[
                {
                  label: "Sentiment score",
                  value: output.summary.score === null ? "–" : `${Math.round(output.summary.score)}/100`,
                  current: output.summary.score ?? undefined,
                  previous: previous?.score,
                  points: true,
                },
                { label: "Positive", value: formatPercent(output.summary.positiveShare) },
                { label: "Negative", value: formatPercent(output.summary.negativeShare) },
                { label: "Coverage", value: formatPercent(output.summary.classificationCoverage) },
              ]}
            />
            <Card title="Sentiment per day">
              <TimeChart
                days={points.map((point) => point.day)}
                variant="bar"
                stacked
                label="Mentions per day by sentiment"
                series={parts(output.summary).map((part) => ({
                  key: part.label,
                  label: part.label,
                  color: part.color,
                  values: points.map((point) => point[part.label.toLowerCase() as "positive" | "neutral" | "negative"]),
                }))}
              />
            </Card>
            <Card
              title="By engine"
              readout={engines.length ? "Score /100" : undefined}
              footer={engines.length ? "Sentiment score out of 100, weighted by classified mentions." : undefined}
            >
              {engines.length ? (
                <ul className="nv-list" aria-label="Sentiment score per engine">
                  {engines.map((engine) => (
                    <li className="nv-row" key={engine.engine}>
                      <span className="nv-row-label" title={engine.engine}>
                        {engine.engine}
                      </span>
                      <SplitBar parts={parts(engine)} />
                      <span
                        className="nv-row-value"
                        title={
                          engine.score === null ? "Not enough classified mentions for a score" : "Score out of 100"
                        }
                      >
                        {engine.score === null ? "–" : Math.round(engine.score)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground py-2 text-center text-sm">
                  No answer-engine mentions in this period yet.
                </p>
              )}
            </Card>
          </>
        );
      }}
    </NotraView>
  );
}
