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
                { label: "Lift", numeric: true, optional: true },
                { label: "First cited", numeric: true },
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
                  <Lift key="lift" impact={post.impact} />,
                  post.firstCitedDay ? (
                    <div key="cited" className="whitespace-normal">
                      <div className="text-foreground">{formatDay(post.firstCitedDay)}</div>
                      <div className="text-xs">
                        {[
                          post.firstCitedBy ? engineFamily(post.firstCitedBy) : undefined,
                          post.daysToFirstCitation === null
                            ? undefined
                            : `after ${plural(post.daysToFirstCitation, "day")}`,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </div>
                    </div>
                  ) : (
                    "Not yet"
                  ),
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
