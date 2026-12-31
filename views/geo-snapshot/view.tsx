import { BarList } from "../shared/charts";
import { engineFamily, isAnswerEngine } from "../shared/engines";
import { formatCount, formatPercent, formatPosition, plural, sentenceCase, sumBy } from "../shared/format";
import { Card, FollowUp, Kpis, Notice, NotraView, Pill, type Tone } from "../shared/layout";
import { engineColor } from "../shared/palette";

type Engine = { engine: string; checks: number; mentions: number; citations: number; active?: boolean | null };

type NextAction = {
  priority: "high" | "medium" | "low";
  action: string;
  reason: string;
  tool: string | null;
  arguments: Record<string, unknown> | null;
  usesCredits: boolean;
};

type Hint = Pick<NextAction, "reason" | "tool" | "arguments">;

type Output = {
  visibility: {
    configured: boolean;
    checks: number;
    mentions: number;
    mentionRate: number;
    citations: number;
    avgPosition: number | null;
    engines: Engine[];
  };
  sentiment: { score: number | null; mentions: number } | null;
  changes: { gained: number; lost: number; citationsAdded: number; citationsRemoved: number } | null;
  competitors: { tracked: number; leaders: { brand: string; mentions: number }[] } | null;
  contentGaps: {
    snapshotReady?: boolean;
    aiSearchGapCount?: number;
    promptGapCount: number;
    searchGapCount: number;
  } | null;
  agentReadiness: { status: string; score: number | null; scoreLabel: string | null } | null;
  traffic: { configured: boolean; totals: { crawler: number; aiReferral: number } } | null;
  recommendedNextActions: NextAction[];
  diagnosticHints: Hint[];
  warnings: { section: string; message: string }[];
};

const SECTIONS: Record<string, string> = {
  contentGaps: "content gaps",
  agentReadiness: "agent readiness",
  shelf: "shelf sources",
};

const PRIORITY: Record<NextAction["priority"], Tone> = { high: "bad", medium: "warn", low: "neutral" };
const ENGINES_SHOWN = 6;

function trackedEngines(engines: Engine[]) {
  return engines.filter((row) => isAnswerEngine(row.engine) && row.active !== false);
}

function engineRows(engines: Engine[]) {
  const totals = new Map<string, { checks: number; mentions: number }>();
  for (const row of trackedEngines(engines)) {
    const family = engineFamily(row.engine);
    const total = totals.get(family) ?? { checks: 0, mentions: 0 };
    total.checks += row.checks;
    total.mentions += row.mentions;
    totals.set(family, total);
  }
  return [...totals.entries()]
    .filter(([, total]) => total.checks > 0)
    .map(([engine, total]) => ({ engine, ...total, rate: total.mentions / total.checks }))
    .sort((a, b) => b.rate - a.rate || b.checks - a.checks);
}

function scoreText(score: number | null): string | undefined {
  if (score === null) return undefined;
  return score >= 80 ? "var(--up)" : score >= 50 ? "var(--warn)" : "var(--down)";
}

function Signal({ label, value, detail, color }: { label: string; value: string; detail?: string; color?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted-foreground truncate text-xs">{label}</dt>
      <dd className="mt-1 text-lg leading-tight font-semibold tabular-nums" style={color ? { color } : undefined}>
        {value}
      </dd>
      {detail ? (
        <dd className="text-muted-foreground truncate text-xs" title={detail}>
          {detail}
        </dd>
      ) : null}
    </div>
  );
}

function Signals({ output }: { output: Output }) {
  const { sentiment, changes, contentGaps, agentReadiness, traffic, competitors } = output;
  const leader = competitors?.leaders[0];
  return (
    <Card title="Signals">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 @md:grid-cols-3">
        {sentiment ? (
          <Signal
            label="Sentiment"
            value={sentiment.score === null ? "–" : `${Math.round(sentiment.score)}/100`}
            color={scoreText(sentiment.score)}
          />
        ) : null}
        {agentReadiness ? (
          <Signal
            label="Agent readiness"
            value={agentReadiness.score === null ? "–" : `${Math.round(agentReadiness.score)}/100`}
            detail={
              agentReadiness.status === "not_scanned"
                ? "Not scanned yet"
                : agentReadiness.status === "running"
                  ? "Scan running"
                  : (agentReadiness.scoreLabel ?? undefined)
            }
            color={scoreText(agentReadiness.score)}
          />
        ) : null}
        {changes ? (
          <Signal
            label="Since last scan"
            value={`+${changes.gained} / −${changes.lost}`}
            detail="Mentions gained / lost"
          />
        ) : null}
        {contentGaps ? (
          <Signal
            label="Content gaps"
            value={
              contentGaps.snapshotReady === false
                ? "Preparing"
                : formatCount(
                    contentGaps.promptGapCount + contentGaps.searchGapCount + (contentGaps.aiSearchGapCount ?? 0),
                  )
            }
            detail={
              contentGaps.snapshotReady === false
                ? "Check back shortly"
                : `${contentGaps.promptGapCount} prompt, ${contentGaps.searchGapCount} search, ${contentGaps.aiSearchGapCount ?? 0} AI search`
            }
          />
        ) : null}
        {traffic?.configured ? (
          <Signal
            label="AI traffic"
            value={formatCount(traffic.totals.crawler + traffic.totals.aiReferral)}
            detail={`${formatCount(traffic.totals.aiReferral)} referrals`}
          />
        ) : null}
        {leader ? (
          <Signal
            label="Most mentioned brand"
            value={leader.brand}
            detail={`${plural(leader.mentions, "mention")} · ${plural(competitors!.tracked, "brand")} mentioned`}
          />
        ) : null}
      </dl>
    </Card>
  );
}

export default function GeoSnapshot() {
  return (
    <NotraView<Output>
      title="AI search diagnosis"
      subtitle={(output) =>
        output.visibility.configured
          ? `${plural(
              sumBy(trackedEngines(output.visibility.engines), (row) => row.checks),
              "answer",
            )} checked`
          : undefined
      }
      isEmpty={(output) => !output.visibility.configured}
      emptyMessage="Visibility tracking isn't set up for this project."
      emptyHint="Finish GEO setup in the Notra dashboard, then run a scan."
    >
      {(output, theme) => {
        const { visibility } = output;
        const tracked = trackedEngines(visibility.engines);
        const checks = sumBy(tracked, (row) => row.checks);
        const mentions = sumBy(tracked, (row) => row.mentions);
        const engines = engineRows(visibility.engines);
        const actions = output.recommendedNextActions;
        return (
          <>
            <Kpis
              items={[
                { label: "Mention rate", value: formatPercent(checks ? mentions / checks : null) },
                { label: "Mentions", value: formatCount(mentions) },
                { label: "Citations", value: formatCount(sumBy(tracked, (row) => row.citations)) },
                { label: "Avg. position", value: formatPosition(visibility.avgPosition) },
              ]}
            />
            {actions.length ? (
              <Card title="Do next" readout={plural(actions.length, "action")}>
                <ul className="divide-border divide-y">
                  {actions.map((action) => (
                    <li key={action.action} className="flex min-w-0 items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-medium">{sentenceCase(action.action)}</p>
                          <Pill tone={PRIORITY[action.priority]}>{sentenceCase(action.priority)}</Pill>
                          {action.usesCredits ? <Pill>Uses credits</Pill> : null}
                        </div>
                        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{action.reason}</p>
                      </div>
                      {action.tool ? (
                        <FollowUp
                          prompt={`From my GEO diagnosis: ${sentenceCase(action.action).toLowerCase()}. ${action.reason} Use ${action.tool}${action.arguments ? ` with ${JSON.stringify(action.arguments)}` : ""}.${action.usesCredits ? " Confirm the credit cost with me first." : ""}`}
                        >
                          Do it
                        </FollowUp>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            {output.diagnosticHints.length ? (
              <Card title="Also check">
                <ul className="divide-border divide-y">
                  {output.diagnosticHints.map((hint) => (
                    <li key={hint.reason} className="flex min-w-0 items-start gap-3 py-2.5 first:pt-0 last:pb-0">
                      <p className="min-w-0 flex-1 text-sm">{hint.reason}</p>
                      {hint.tool ? (
                        <FollowUp
                          prompt={`From my GEO diagnosis: ${hint.reason} Use ${hint.tool}${hint.arguments ? ` with ${JSON.stringify(hint.arguments)}` : ""}.`}
                        >
                          Do it
                        </FollowUp>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            {engines.length ? (
              <Card
                title="Mention rate per engine"
                footer={
                  engines.length > ENGINES_SHOWN
                    ? `${plural(engines.length - ENGINES_SHOWN, "more engine")} with lower rates`
                    : undefined
                }
              >
                <BarList
                  label="Mention rate per engine"
                  rows={engines.slice(0, ENGINES_SHOWN).map((engine) => ({
                    label: engine.engine,
                    value: engine.rate,
                    max: 1,
                    display: formatPercent(engine.rate),
                    color: engineColor(engine.engine, theme),
                  }))}
                />
              </Card>
            ) : (
              <Card>
                <p className="text-muted-foreground text-sm">
                  No answer-engine checks in this window yet. Run a GEO scan to start.
                </p>
              </Card>
            )}
            <Signals output={output} />
            {output.warnings.length ? (
              <Notice>
                Couldn't load{" "}
                {output.warnings.map((warning) => SECTIONS[warning.section] ?? warning.section).join(", ")}. The rest of
                the diagnosis is complete.
              </Notice>
            ) : null}
          </>
        );
      }}
    </NotraView>
  );
}
