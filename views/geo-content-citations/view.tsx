import { Fragment } from "react";
import { engineFamily } from "../shared/engines";
import { formatDay, formatPercent, plural } from "../shared/format";
import { ExternalLink, Kpis, NotraView, Pill } from "../shared/layout";
import { DataTable } from "../shared/table";

type Post = {
  postId: string;
  title: string;
  url: string | null;
  publishedDay: string;
  firstCitedDay: string | null;
  daysToFirstCitation: number | null;
  firstCitedBy: string | null;
  citations: number;
  engines: { engine: string; citations: number }[];
  impact: { status: "ok" | "not_enough_data"; liftPts: number | null } | null;
};

type Output = {
  configured: boolean;
  from: string;
  to: string;
  published: number;
  cited: number;
  medianDaysToFirstCitation: number | null;
  posts: Post[];
};

const SHOWN = 10;

/** Citations per engine family, busiest first, e.g. ["ChatGPT 11", "Claude 7"]. */
function citedBy(post: Post): string[] {
  const families = new Map<string, number>();
  for (const { engine, citations } of post.engines) {
    const family = engineFamily(engine);
    families.set(family, (families.get(family) ?? 0) + citations);
  }
  return [...families]
    .filter(([, citations]) => citations > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([family, citations]) => `${family} ${citations}`);
}

function CitedBy({ post }: { post: Post }) {
  if (!post.url) return <span className="text-muted-foreground text-xs">Not live</span>;
  if (post.citations === 0) return <span className="text-muted-foreground">–</span>;
  return (
    <div className="whitespace-normal">
      <div className="text-foreground">{plural(post.citations, "answer")}</div>
      <div className="text-xs">
        {citedBy(post).map((engine, index) => (
          <Fragment key={engine}>
            {index > 0 ? " " : null}
            <span className="whitespace-nowrap">{index > 0 ? `· ${engine}` : engine}</span>
          </Fragment>
        ))}
      </div>
    </div>
  );
}

function Lift({ impact }: { impact: Post["impact"] }) {
  if (!impact) return <span className="text-muted-foreground">–</span>;
  if (impact.status === "not_enough_data" || impact.liftPts === null)
    return (
      <span className="text-muted-foreground text-xs" title="Too few answers before or after publishing">
        Too early
      </span>
    );
  const points = Math.round(impact.liftPts);
  return (
    <Pill tone={points > 0 ? "good" : points < 0 ? "bad" : "neutral"}>
      {points > 0 ? "+" : points < 0 ? "−" : ""}
      {Math.abs(points)} pts
    </Pill>
  );
}

export default function GeoContentCitations() {
  return (
    <NotraView<Output>
      title="Content citations"
      subtitle={(output) => (output.from ? `${formatDay(output.from)} – ${formatDay(output.to)}` : undefined)}
      isEmpty={(output) => !output.configured || output.posts.length === 0}
      emptyMessage="No posts were published or cited in this period."
      emptyHint="Publish posts through Notra to see when AI answers start citing them."
    >
      {(output) => {
        const posts = output.posts.slice(0, SHOWN);
        return (
          <>
            <Kpis
              items={[
                { label: "Published", value: String(output.published) },
                { label: "Cited by AI", value: String(output.cited) },
                { label: "Cite rate", value: formatPercent(output.published ? output.cited / output.published : null) },
                {
                  label: "Median to first cite",
                  value:
                    output.medianDaysToFirstCitation === null ? "–" : plural(output.medianDaysToFirstCitation, "day"),
                },
              ]}
            />
            <DataTable
              title="Posts"
              readout={output.posts.length > SHOWN ? `${SHOWN} of ${output.posts.length}` : undefined}
              columns={[
                { label: "Post", wrap: true },
                { label: "Cited by", numeric: true },
                { label: "First cited", numeric: true, optional: true },
                { label: "Time to cite", numeric: true },
                { label: "Lift", numeric: true, optional: true },
              ]}
              rows={posts.map((post) => ({
                key: post.postId,
                cells: [
                  <div key="post" className="min-w-0">
                    {post.url ? (
                      <ExternalLink href={post.url} wrap>
                        {post.title}
                      </ExternalLink>
                    ) : (
                      <span className="font-medium">{post.title}</span>
                    )}
                    <div className="text-muted-foreground mt-0.5 text-xs">Published {formatDay(post.publishedDay)}</div>
                  </div>,
                  <CitedBy key="cited-by" post={post} />,
                  post.firstCitedDay ? formatDay(post.firstCitedDay) : "–",
                  post.daysToFirstCitation === null
                    ? "–"
                    : post.daysToFirstCitation === 0
                      ? "Same day"
                      : plural(post.daysToFirstCitation, "day"),
                  <Lift key="lift" impact={post.impact} />,
                ],
              }))}
              footer="Lift compares the targeted prompt's visibility with all other prompts, 14 days before and after publishing."
            />
          </>
        );
      }}
    </NotraView>
  );
}
