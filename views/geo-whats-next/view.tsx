import { plural } from "../shared/format";
import { Card, ExternalLink, FollowUp, NotraView, Pill, type Tone } from "../shared/layout";

type Item = {
  key: string;
  rank: number;
  featured: boolean;
  category: string;
  why: string;
  suggestedAction: string;
  title: string;
  url: string | null;
};

type Output = { items: Item[]; totalCount?: number };

const SHOWN = 8;

const CATEGORIES: Record<string, { label: string; tone: Tone }> = {
  blocker: { label: "Blocker", tone: "bad" },
  setting: { label: "Setting", tone: "neutral" },
  site_fix_draft: { label: "Site fix to review", tone: "accent" },
  draft: { label: "Draft to review", tone: "accent" },
  essential_fix: { label: "Essential fix", tone: "warn" },
  todo: { label: "To-do", tone: "neutral" },
  recommended_fix: { label: "Recommended fix", tone: "neutral" },
  content_gap: { label: "Content gap", tone: "good" },
  api_agent_fix: { label: "API agents", tone: "neutral" },
};

function ItemRow({ item, position }: { item: Item; position: number }) {
  const category = CATEGORIES[item.category] ?? { label: item.category, tone: "neutral" as const };
  return (
    <li className="flex min-w-0 gap-3 py-3 first:pt-0 last:pb-0">
      <span
        className="bg-muted text-muted-foreground mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums"
        aria-hidden
      >
        {position}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm leading-snug font-medium [overflow-wrap:anywhere]">{item.title}</p>
          <Pill tone={category.tone}>{category.label}</Pill>
        </div>
        <p className="text-muted-foreground mt-1 text-xs leading-relaxed">{item.why}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <FollowUp prompt={`Help me with "${item.title}" from my GEO what's next list: ${item.suggestedAction}`}>
            {item.suggestedAction.length > 40 ? "Help me do this" : item.suggestedAction}
          </FollowUp>
          {item.url ? (
            <ExternalLink href={item.url} className="text-xs">
              Open<span className="sr-only"> {item.title}</span>
            </ExternalLink>
          ) : null}
        </div>
      </div>
    </li>
  );
}

export default function GeoWhatsNext() {
  return (
    <NotraView<Output>
      title="What's next"
      subtitle={(output) => `${plural(output.totalCount ?? output.items.length, "item")}, most valuable first`}
      isEmpty={(output) => output.items.length === 0}
      emptyMessage="Nothing is waiting on you right now."
      emptyHint="New items show up after scans, readiness checks and Autopilot runs."
    >
      {(output) => {
        const items = [...output.items].sort((a, b) => a.rank - b.rank);
        const featured = items.filter((item) => item.featured);
        const first = featured.length ? featured : items.slice(0, 3);
        const rest = items.filter((item) => !first.includes(item));
        const shown = rest.slice(0, Math.max(0, SHOWN - first.length));
        const hidden = (output.totalCount ?? items.length) - first.length - shown.length;
        return (
          <>
            <Card title="Do first">
              <ul className="divide-border divide-y">
                {first.map((item, index) => (
                  <ItemRow key={item.key} item={item} position={index + 1} />
                ))}
              </ul>
            </Card>
            {rest.length ? (
              <Card title="Then" footer={hidden ? `${plural(hidden, "more item")} further down the list.` : undefined}>
                {shown.length ? (
                  <ul className="divide-border divide-y">
                    {shown.map((item, index) => (
                      <ItemRow key={item.key} item={item} position={first.length + index + 1} />
                    ))}
                  </ul>
                ) : null}
              </Card>
            ) : null}
          </>
        );
      }}
    </NotraView>
  );
}
