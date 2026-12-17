import { Gauge, TimeChart } from "../shared/charts";
import { formatDay, plural, sentenceCase } from "../shared/format";
import { Card, ExternalLink, Kpis, Notice, NotraView, Pill } from "../shared/layout";
import { pick, PRIMARY, scoreColor } from "../shared/palette";
import { DataTable } from "../shared/table";

type Tier = { earned: number; available: number; passing: number; total: number };

type Issue = {
  id: string;
  name: string;
  tier: "essential" | "recommended" | "bonus";
  result: "failed" | "partial";
  details: string | null;
  recommendation: string | null;
};

type Report = {
  status: "running" | "completed" | "failed";
  score: number | null;
  scoreLabel: string | null;
  scoreBreakdown: { essential: Tier; recommended: Tier; bonus: { points: number } } | null;
  issues: Issue[];
  reportUrl: string | null;
  errorMessage: string | null;
  scannedAt: string | null;
};

type Change = { id: string; name: string };

type Output = {
  targetUrl: string;
  report: Report | null;
  scan: Report | null;
  history: { id: string; score: number | null; scannedAt: string }[];
  comparison: {
    previousScore: number | null;
    previousScannedAt: string;
    resolved: Change[];
    added: Change[];
    improved: Change[];
    worsened: Change[];
  } | null;
};

const TIER_ORDER = { essential: 0, recommended: 1, bonus: 2 } as const;
const MAX_ISSUES = 8;

function ScanNotice({ scan }: { scan: Report | null }) {
  if (scan?.status === "running")
    return <Notice tone="neutral">A new scan is running. Results update when it finishes.</Notice>;
  if (scan?.status === "failed")
    return (
      <Notice>
        The latest scan failed{scan.errorMessage ? `: ${scan.errorMessage.replace(/\.?$/, ".")}` : "."} Showing the last
        completed scan.
      </Notice>
    );
  return null;
}

function Changes({ comparison }: { comparison: NonNullable<Output["comparison"]> }) {
  const groups = [
    { label: "Fixed", tone: "good" as const, items: comparison.resolved },
    { label: "Improved", tone: "warn" as const, items: comparison.improved },
    { label: "New", tone: "bad" as const, items: comparison.added },
    { label: "Worsened", tone: "bad" as const, items: comparison.worsened },
  ].filter((group) => group.items.length);
  if (!groups.length) return null;
  return (
    <Card title={`Since ${formatDay(comparison.previousScannedAt)}`}>
      <ul className="flex flex-col gap-2 text-sm">
        {groups.flatMap((group) =>
          group.items.map((item) => (
            <li key={`${group.label}-${item.id}`} className="flex min-w-0 items-center gap-2">
              <Pill tone={group.tone}>{group.label}</Pill>
              <span className="truncate" title={item.name}>
                {item.name}
              </span>
            </li>
          )),
        )}
      </ul>
    </Card>
  );
}

export default function GeoAgentReadiness() {
  return (
    <NotraView<Output>
      title="Agent readiness"
      subtitle={(output) =>
        [output.targetUrl, output.report?.scannedAt ? `Scanned ${formatDay(output.report.scannedAt)}` : undefined]
          .filter(Boolean)
          .join(" · ")
      }
      isEmpty={(output) => !output.report || output.report.score === null}
      emptyMessage={(output) =>
        output.scan?.status === "running"
          ? "The first readiness scan is running."
          : output.scan?.status === "failed"
            ? `The readiness scan failed${output.scan.errorMessage ? `: ${output.scan.errorMessage}` : "."}`
            : "No completed readiness scan yet."
      }
      emptyHint="Start one with start_geo_agent_readiness_scan."
    >
      {(output, theme) => {
        const report = output.report!;
        const score = report.score ?? 0;
        const breakdown = report.scoreBreakdown;
        const history = [...output.history]
          .filter((item) => item.score !== null)
          .sort((a, b) => a.scannedAt.localeCompare(b.scannedAt));
        const issues = [...report.issues].sort(
          (a, b) =>
            TIER_ORDER[a.tier] - TIER_ORDER[b.tier] || (a.result === b.result ? 0 : a.result === "failed" ? -1 : 1),
        );
        return (
          <>
            <ScanNotice scan={output.scan} />
            <Card>
              <div className="nv-split">
                <Gauge value={score} label={report.scoreLabel ?? "Score"} color={scoreColor(score, theme)} />
                <Kpis
                  items={[
                    {
                      label: "Score",
                      value: `${Math.round(score)}/100`,
                      current: score,
                      previous: output.comparison?.previousScore,
                      points: true,
                    },
                    ...(breakdown
                      ? [
                          {
                            label: "Essential checks",
                            value: `${breakdown.essential.passing}/${breakdown.essential.total}`,
                          },
                          {
                            label: "Recommended",
                            value: `${breakdown.recommended.passing}/${breakdown.recommended.total}`,
                          },
                          { label: "Bonus points", value: String(breakdown.bonus.points) },
                        ]
                      : []),
                  ]}
                />
              </div>
            </Card>
            {output.comparison ? <Changes comparison={output.comparison} /> : null}
            {history.length > 1 ? (
              <Card title="Score history">
                <TimeChart
                  days={history.map((item) => item.scannedAt)}
                  variant="line"
                  height={140}
                  label="Readiness score per scan"
                  series={[
                    {
                      key: "score",
                      label: "Score",
                      color: pick(PRIMARY, theme),
                      values: history.map((item) => item.score ?? 0),
                    },
                  ]}
                />
              </Card>
            ) : null}
            {issues.length ? (
              <DataTable
                title="Open issues"
                readout={
                  issues.length > MAX_ISSUES ? `${MAX_ISSUES} of ${issues.length}` : plural(issues.length, "issue")
                }
                columns={[
                  { label: "Check", wrap: true },
                  { label: "Status", numeric: true },
                ]}
                rows={issues.slice(0, MAX_ISSUES).map((issue) => ({
                  key: issue.id,
                  cells: [
                    <div key="check">
                      <div className="font-medium">{issue.name}</div>
                      {issue.details ? (
                        <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed">{issue.details}</p>
                      ) : null}
                      {issue.recommendation ? (
                        <p className="text-foreground/80 mt-0.5 text-xs leading-relaxed">{issue.recommendation}</p>
                      ) : null}
                    </div>,
                    <div key="status" className="flex flex-col items-end gap-1">
                      <Pill tone={issue.result === "failed" ? "bad" : "warn"}>{sentenceCase(issue.result)}</Pill>
                      <Pill>{sentenceCase(issue.tier)}</Pill>
                    </div>,
                  ],
                }))}
                footer={report.reportUrl ? <ExternalLink href={report.reportUrl}>Full report</ExternalLink> : undefined}
              />
            ) : (
              <Notice tone="neutral">No open issues in this report.</Notice>
            )}
          </>
        );
      }}
    </NotraView>
  );
}
