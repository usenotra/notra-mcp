import { formatCount, formatDay, formatPercent, formatPosition, sumBy } from "../shared/format";
import { Kpis, Notice, NotraView } from "../shared/layout";
import { DataTable } from "../shared/table";

type Query = {
  query: string;
  clicks: number;
  impressions: number;
  position: number;
  page?: string;
  aiImpressions?: number;
  aiClicks?: number;
};

type Unavailable = "reauth_required" | "not_connected" | "data_disabled" | "no_property";

type Output = {
  connected: boolean;
  unavailable: Unavailable | null;
  siteUrl: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  queries: Query[];
};

const SHOWN = 12;

const UNAVAILABLE: Record<Unavailable, { message: string; hint: string }> = {
  not_connected: {
    message: "Google Search Console isn't connected.",
    hint: "Connect it in the Notra dashboard to see the queries people search for.",
  },
  reauth_required: {
    message: "Google Search Console needs to be reconnected.",
    hint: "Google revoked access. Reconnect it in the Notra dashboard.",
  },
  data_disabled: {
    message: "Google Search data is turned off for this project.",
    hint: "Turn it back on in the Notra dashboard to sync queries again.",
  },
  no_property: {
    message: "No Search Console property is selected.",
    hint: "Pick the property for this site in the Notra dashboard.",
  },
};

function siteLabel(siteUrl: string): string {
  return siteUrl
    .replace(/^sc-domain:/, "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "");
}

export default function GeoSearchConsole() {
  return (
    <NotraView<Output>
      title="Google Search"
      subtitle={(output) =>
        [
          output.siteUrl ? siteLabel(output.siteUrl) : undefined,
          output.lastSyncedAt ? `Synced ${formatDay(output.lastSyncedAt)}` : undefined,
        ]
          .filter(Boolean)
          .join(" · ")
      }
      isEmpty={(output) => output.unavailable !== null || output.queries.length === 0}
      emptyMessage={(output) =>
        output.unavailable
          ? UNAVAILABLE[output.unavailable].message
          : output.lastError
            ? `The last sync failed: ${output.lastError}`
            : "No queries synced yet."
      }
      emptyHint={(output) =>
        output.unavailable
          ? UNAVAILABLE[output.unavailable].hint
          : "Queries sync once a day after Search Console is connected."
      }
    >
      {(output) => {
        const clicks = sumBy(output.queries, (query) => query.clicks);
        const impressions = sumBy(output.queries, (query) => query.impressions);
        const position = impressions
          ? sumBy(output.queries, (query) => query.position * query.impressions) / impressions
          : null;
        const hasAi = output.queries.some((query) => query.aiImpressions !== undefined);
        const aiImpressions = sumBy(output.queries, (query) => query.aiImpressions ?? 0);
        const queries = output.queries.slice(0, SHOWN);
        return (
          <>
            {output.lastError ? <Notice>The last sync failed: {output.lastError}</Notice> : null}
            <Kpis
              items={[
                { label: "Clicks", value: formatCount(clicks) },
                { label: "Impressions", value: formatCount(impressions) },
                { label: "Click rate", value: formatPercent(impressions ? clicks / impressions : null) },
                {
                  label: "Avg. position",
                  value: formatPosition(position),
                  hint: "Weighted by impressions",
                },
                ...(hasAi
                  ? [
                      {
                        label: "AI Overview impr.",
                        value: formatCount(aiImpressions),
                        hint: "Impressions in AI Overviews and AI Mode",
                      },
                    ]
                  : []),
              ]}
            />
            <DataTable
              title="Queries by opportunity"
              readout={
                output.queries.length > SHOWN ? `Top ${SHOWN} of ${formatCount(output.queries.length)}` : undefined
              }
              columns={[
                { label: "Query", wrap: true },
                { label: "Clicks", numeric: true },
                { label: "Impr.", numeric: true, optional: true },
                ...(hasAi ? [{ label: "AI impr.", numeric: true, optional: true }] : []),
                { label: "Pos.", numeric: true },
              ]}
              rows={queries.map((query) => ({
                key: query.query,
                cells: [
                  <div key="query" className="min-w-0">
                    <div className="font-medium">{query.query}</div>
                    {query.page ? (
                      <div className="text-muted-foreground mt-0.5 text-xs [overflow-wrap:anywhere]">
                        {query.page.replace(/^https?:\/\/[^/]+/, "") || "/"}
                      </div>
                    ) : null}
                  </div>,
                  formatCount(query.clicks),
                  formatCount(query.impressions),
                  ...(hasAi ? [formatCount(query.aiImpressions)] : []),
                  formatPosition(query.position),
                ],
              }))}
            />
          </>
        );
      }}
    </NotraView>
  );
}
