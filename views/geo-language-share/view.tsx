import { BarList } from "../shared/charts";
import { formatCount, formatPercent, plural } from "../shared/format";
import { Card, NotraView } from "../shared/layout";
import { pick, SECONDARY } from "../shared/palette";

type Output = {
  configured: boolean;
  points: { language: string; checks: number; mentions: number; mentionRate: number; citations: number }[];
};

export default function GeoLanguageShare() {
  return (
    <NotraView<Output>
      title="Visibility by language"
      subtitle={(output) => plural(output.points.length, "language")}
      isEmpty={(output) => !output.configured || output.points.length === 0}
      emptyMessage="No checks in other languages yet."
      emptyHint="Add prompts in another language to compare visibility."
    >
      {(output, theme) => (
        <Card title="Mention rate per prompt language">
          <BarList
            label="Mention rate per prompt language"
            rows={[...output.points]
              .sort((a, b) => b.mentionRate - a.mentionRate)
              .map((point) => ({
                label: point.language,
                value: point.mentionRate,
                max: 1,
                display: `${formatPercent(point.mentionRate)} · ${formatCount(point.mentions)}/${formatCount(point.checks)}`,
                color: pick(SECONDARY, theme),
              }))}
          />
        </Card>
      )}
    </NotraView>
  );
}
