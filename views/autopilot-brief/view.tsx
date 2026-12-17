import { formatDay, plural } from "../shared/format";
import { Card, FollowUp, Kpis, NotraView, Pill, type Tone } from "../shared/layout";

type Action = "merge" | "write" | "publish" | "open_pull_request" | "send";

type Item = {
  id: string;
  kind: string;
  title: string;
  status: string;
  state: string;
  action: Action | null;
  destinationNotice?: string;
};

type Output = {
  brief: {
    id: string;
    date: string;
    headline: string;
    summary: string;
    sectionTitles: string[];
    items: Item[];
  } | null;
};

const KINDS: Record<string, string> = {
  readiness: "Readiness",
  keywords: "Keywords",
  commits: "From commits",
  prompts: "Prompts",
  competitors: "Competitors",
  refresh: "Refresh",
  comparisons: "Comparison",
  rendering: "Rendering",
  links: "Links",
  landing: "Landing page",
  outreach: "Outreach",
};

const STATES: Record<string, { label: string; tone: Tone }> = {
  idea: { label: "Idea", tone: "neutral" },
  writing: { label: "Writing", tone: "accent" },
  in_review: { label: "In review", tone: "accent" },
  published: { label: "Published", tone: "good" },
  verified: { label: "Verified", tone: "good" },
  not_moving: { label: "Not moving", tone: "warn" },
  closed: { label: "Closed", tone: "neutral" },
  failed: { label: "Failed", tone: "bad" },
};

const ACTIONS: Record<Action, string> = {
  merge: "Merge",
  write: "Write it",
  publish: "Publish",
  open_pull_request: "Open PR",
  send: "Send",
};

function ItemRow({ item }: { item: Item }) {
  const state = STATES[item.state] ?? { label: item.state, tone: "neutral" as const };
  return (
    <li className="flex min-w-0 items-start gap-3 py-2.5 first:pt-0 last:pb-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm leading-snug font-medium [overflow-wrap:anywhere]">{item.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground text-xs">{KINDS[item.kind] ?? item.kind}</span>
          <Pill tone={state.tone}>{state.label}</Pill>
        </div>
        {item.destinationNotice ? <p className="mt-1.5 text-xs text-[var(--warn)]">{item.destinationNotice}</p> : null}
      </div>
      {item.action || item.destinationNotice ? (
        <FollowUp
          prompt={
            item.destinationNotice
              ? `Help me choose a blog destination for the Autopilot item "${item.title}" (${item.id}) before approving it.`
              : item.action === "publish"
                ? `Check that a blog is connected for the Autopilot item "${item.title}" (${item.id}), read it again, then approve it with action publish.`
                : `Approve the Autopilot item "${item.title}" (${item.id}) with action ${item.action}.`
          }
        >
          {item.destinationNotice || !item.action ? "Choose blog" : ACTIONS[item.action]}
        </FollowUp>
      ) : null}
    </li>
  );
}

export default function AutopilotBrief() {
  return (
    <NotraView<Output>
      title="Autopilot brief"
      subtitle={(output) => (output.brief ? formatDay(output.brief.date) : undefined)}
      isEmpty={(output) => output.brief === null}
      emptyMessage="No brief was written for this day."
      emptyHint="Autopilot writes one each morning while the daily brief is on."
    >
      {(output) => {
        const brief = output.brief!;
        const waiting = brief.items.filter((item) => item.action !== null || item.destinationNotice);
        const rest = brief.items.filter((item) => !waiting.includes(item));
        const done = brief.items.filter((item) => item.state === "published" || item.state === "verified").length;
        return (
          <>
            <Card>
              <h2 className="text-base leading-snug font-semibold tracking-tight">{brief.headline}</h2>
              <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed whitespace-pre-line">
                {brief.summary}
              </p>
            </Card>
            {brief.items.length ? (
              <Kpis
                items={[
                  { label: "Items", value: String(brief.items.length) },
                  { label: "Waiting for you", value: String(waiting.length) },
                  { label: "Shipped", value: String(done) },
                ]}
              />
            ) : null}
            {waiting.length ? (
              <Card title="Waiting for your yes" readout={plural(waiting.length, "item")}>
                <ul className="divide-border divide-y">
                  {waiting.map((item) => (
                    <ItemRow key={item.id} item={item} />
                  ))}
                </ul>
              </Card>
            ) : null}
            {rest.length ? (
              <Card title="Also in this brief" readout={plural(rest.length, "item")}>
                <ul className="divide-border divide-y">
                  {rest.map((item) => (
                    <ItemRow key={item.id} item={item} />
                  ))}
                </ul>
              </Card>
            ) : null}
          </>
        );
      }}
    </NotraView>
  );
}
