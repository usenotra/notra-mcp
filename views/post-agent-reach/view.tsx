import { formatCount } from "../shared/format";
import { ExternalLink, Kpis, NotraView, State } from "../shared/layout";
import { TrafficCharts, type TrafficPoint, type TrafficSource } from "../shared/traffic";

type Output = {
  agentReach: {
    url: string;
    configured: boolean;
    totals: { crawled: number; cited: number; referred: number; total: number };
    sources: TrafficSource[];
    points: TrafficPoint[];
  } | null;
};

export default function PostAgentReach() {
  return (
    <NotraView<Output>
      title="Post agent reach"
      subtitle={(output) => output.agentReach?.url}
      isEmpty={(output) => !output.agentReach}
      emptyMessage="This post is not live on a Notra Site yet."
      emptyHint="Agent reach appears once the post is published to a Notra Site."
    >
      {(output, theme) => {
        const reach = output.agentReach!;
        if (!reach.configured)
          return (
            <State
              message="AI traffic tracking is off for this site."
              hint="Turn it on in the site's analytics settings to see who reads this post."
            />
          );
        return (
          <>
            <Kpis
              items={[
                { label: "Total AI visits", value: formatCount(reach.totals.total) },
                { label: "Crawled", value: formatCount(reach.totals.crawled) },
                { label: "Cited", value: formatCount(reach.totals.cited) },
                { label: "Referred", value: formatCount(reach.totals.referred) },
              ]}
            />
            {reach.totals.total === 0 ? (
              <State
                message="No AI agent has visited this post yet."
                hint="Crawlers usually find new posts within a few days."
              />
            ) : (
              <TrafficCharts points={reach.points} sources={reach.sources} theme={theme} />
            )}
            <p className="px-1 text-xs">
              <ExternalLink href={reach.url}>Open post</ExternalLink>
            </p>
          </>
        );
      }}
    </NotraView>
  );
}
