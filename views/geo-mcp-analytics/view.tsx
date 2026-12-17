import { TimeChart } from "../shared/charts";
import { formatCount, formatMs, formatPercent, formatPeriod } from "../shared/format";
import { Card, Kpis, Notice, NotraView } from "../shared/layout";
import { MUTED, pick, PRIMARY, REFERRAL, SECONDARY } from "../shared/palette";
import { DataTable } from "../shared/table";

type Output = {
  configured: boolean;
  server: { name: string; version: string } | null;
  totals: {
    requests: number;
    previousRequests: number;
    toolCalls: number;
    previousToolCalls: number;
    errors: number;
    previousErrors: number;
    sessions: number;
    previousSessions: number;
    users: number;
    previousUsers: number;
    p95Ms: number;
    previousP95Ms: number;
  };
  daily: { day: string; toolsCall: number; resourcesRead: number; promptsGet: number; other: number; errors: number }[];
  tools: { name: string; calls: number; errors: number; users?: number; p95Ms: number }[];
  catalog?: { unusedTools: { name: string }[] } | null;
  nextCursor?: string | null;
};

export default function GeoMcpAnalytics() {
  return (
    <NotraView<Output>
      title="MCP server analytics"
      subtitle={(output) =>
        [
          output.server ? `${output.server.name} ${output.server.version}` : undefined,
          formatPeriod(output.daily.map((day) => day.day).sort()),
        ]
          .filter(Boolean)
          .join(" · ")
      }
      isEmpty={(output) => !output.configured}
      emptyMessage="No MCP usage recorded yet."
      emptyHint="Track your server with @usenotra/geo/mcp."
    >
      {(output, theme) => {
        const { totals } = output;
        const daily = [...output.daily].sort((a, b) => a.day.localeCompare(b.day));
        const tools = [...output.tools].sort((a, b) => b.calls - a.calls).slice(0, 8);
        const hasUsers = tools.some((tool) => tool.users !== undefined);
        const unused = output.catalog?.unusedTools ?? [];
        return (
          <>
            <Kpis
              items={[
                {
                  label: "Requests",
                  value: formatCount(totals.requests),
                  current: totals.requests,
                  previous: totals.previousRequests,
                },
                {
                  label: "Tool calls",
                  value: formatCount(totals.toolCalls),
                  current: totals.toolCalls,
                  previous: totals.previousToolCalls,
                },
                {
                  label: "Sessions",
                  value: formatCount(totals.sessions),
                  current: totals.sessions,
                  previous: totals.previousSessions,
                },
                {
                  label: "Users",
                  value: formatCount(totals.users),
                  current: totals.users,
                  previous: totals.previousUsers,
                },
                {
                  label: "Error rate",
                  value: formatPercent(totals.requests ? totals.errors / totals.requests : null),
                  current: totals.requests ? (totals.errors / totals.requests) * 100 : undefined,
                  previous: totals.previousRequests ? (totals.previousErrors / totals.previousRequests) * 100 : null,
                  lowerIsBetter: true,
                  points: true,
                },
                {
                  label: "p95 latency",
                  value: totals.requests ? formatMs(totals.p95Ms) : "–",
                  current: totals.requests ? totals.p95Ms : undefined,
                  previous: totals.previousP95Ms,
                  lowerIsBetter: true,
                },
              ]}
            />
            <Card title="Requests per day">
              <TimeChart
                days={daily.map((day) => day.day)}
                stacked
                label="MCP requests per day by method"
                series={[
                  {
                    key: "toolsCall",
                    label: "tools/call",
                    color: pick(PRIMARY, theme),
                    values: daily.map((day) => day.toolsCall),
                  },
                  {
                    key: "resourcesRead",
                    label: "resources/read",
                    color: pick(SECONDARY, theme),
                    values: daily.map((day) => day.resourcesRead),
                  },
                  {
                    key: "promptsGet",
                    label: "prompts/get",
                    color: pick(REFERRAL, theme),
                    values: daily.map((day) => day.promptsGet),
                  },
                  { key: "other", label: "Other", color: pick(MUTED, theme), values: daily.map((day) => day.other) },
                ]}
              />
            </Card>
            {tools.length ? (
              <DataTable
                title="Top tools"
                readout={
                  output.nextCursor
                    ? `Top ${tools.length}`
                    : output.tools.length > tools.length
                      ? `Top ${tools.length} of ${output.tools.length}`
                      : undefined
                }
                columns={[
                  { label: "Tool", wrap: true },
                  { label: "Calls", numeric: true },
                  ...(hasUsers ? [{ label: "Users", numeric: true, optional: true }] : []),
                  { label: "Errors", numeric: true, optional: true },
                  { label: "p95", numeric: true },
                ]}
                rows={tools.map((tool) => ({
                  key: tool.name,
                  cells: [
                    <span key="name" className="font-mono text-xs">
                      {tool.name}
                    </span>,
                    formatCount(tool.calls),
                    ...(hasUsers ? [formatCount(tool.users)] : []),
                    formatPercent(tool.calls ? tool.errors / tool.calls : null),
                    formatMs(tool.p95Ms),
                  ],
                }))}
              />
            ) : null}
            {unused.length ? (
              <Notice tone="neutral">
                {output.nextCursor
                  ? "Listed tools never called include"
                  : unused.length === 1
                    ? "1 listed tool was never called:"
                    : `${unused.length} listed tools were never called:`}{" "}
                {unused
                  .slice(0, 6)
                  .map((tool) => tool.name)
                  .join(", ")}
                {unused.length > 6 ? ` and ${unused.length - 6} more` : ""}
                {output.nextCursor ? ", with more on the next page." : "."}
              </Notice>
            ) : null}
          </>
        );
      }}
    </NotraView>
  );
}
