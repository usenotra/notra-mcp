import { formatCount, formatPercent, plural } from "../shared/format";
import { Kpis, NotraView } from "../shared/layout";
import { TrafficCharts, type TrafficPoint, type TrafficSource } from "../shared/traffic";

type Output = {
  configured: boolean;
  classification?: { classifiedShare: number | null } | null;
  totals: { crawler: number; cited: number; aiReferral: number; conversions: number | null };
  previousConversions: number | null;
  sources: TrafficSource[];
  points: TrafficPoint[];
  totalCount?: number;
  sourcePoints?: unknown[];
};

function sourceTotal(output: Output) {
  return output.sourcePoints || output.totalCount === undefined ? output.sources.length : output.totalCount;
}

export default function GeoAiTraffic() {
  return (
    <NotraView<Output>
      title="AI traffic"
      subtitle={(output) => {
        const sources = plural(sourceTotal(output), "source");
        const share = output.classification?.classifiedShare;
        return share === null || share === undefined
          ? sources
          : `${sources} · ${formatPercent(share)} of requests classified`;
      }}
      isEmpty={(output) => !output.configured}
      emptyMessage="AI traffic tracking is not set up."
      emptyHint="Call get_geo_ingest_setup for setup steps."
    >
      {(output, theme) => (
        <>
          <Kpis
            items={[
              { label: "Crawler visits", value: formatCount(output.totals.crawler) },
              { label: "Cited", value: formatCount(output.totals.cited) },
              { label: "AI referrals", value: formatCount(output.totals.aiReferral) },
              {
                label: "Conversions",
                value: formatCount(output.totals.conversions),
                current: output.totals.conversions ?? undefined,
                previous: output.previousConversions,
              },
            ]}
          />
          <TrafficCharts
            points={output.points}
            sources={output.sources}
            theme={theme}
            totalSources={sourceTotal(output)}
          />
        </>
      )}
    </NotraView>
  );
}
