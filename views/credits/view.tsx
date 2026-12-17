import { formatDay, formatMoney, formatPercent } from "../shared/format";
import { Card, NotraView, Pill } from "../shared/layout";

type Balance = {
  remaining: number;
  granted: number;
  used: number;
  unlimited: boolean;
  overageAllowed: boolean;
  nextResetAt: string | null;
};

type Output = { credits: Balance | { plan: string; unlimited: boolean } | null };

function isBalance(credits: Output["credits"]): credits is Balance {
  return credits !== null && "remaining" in credits;
}

function BalanceCard({ credits }: { credits: Balance }) {
  const ratio = credits.granted > 0 ? credits.used / credits.granted : credits.used > 0 ? 1 : 0;
  const used = Math.min(1, ratio);
  const low =
    !credits.unlimited &&
    (credits.remaining <= 0 || (credits.granted > 0 && credits.remaining / credits.granted < 0.1));
  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-muted-foreground text-xs">Remaining</p>
          <p className="mt-1.5 text-3xl leading-none font-semibold tracking-tight tabular-nums">
            {credits.unlimited ? "Unlimited" : formatMoney(credits.remaining)}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {low ? <Pill tone="bad">Running low</Pill> : null}
          {credits.overageAllowed ? <Pill tone="accent">Overage on</Pill> : null}
        </div>
      </div>
      {credits.unlimited ? null : (
        <>
          <div
            className="nv-bar-track mt-4"
            role="meter"
            aria-label="Credits used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(used * 100)}
          >
            <div
              className="nv-bar-fill"
              style={{ width: `${used * 100}%`, background: low ? "var(--down)" : "var(--primary)" }}
            />
          </div>
          <dl className="text-muted-foreground mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs">
            <div className="flex gap-1">
              <dt>Used</dt>
              <dd className="text-foreground tabular-nums">
                {formatMoney(credits.used)} of {formatMoney(credits.granted)}
                {credits.granted > 0 ? ` (${formatPercent(ratio)})` : ""}
              </dd>
            </div>
            {credits.nextResetAt ? (
              <div className="flex gap-1">
                <dt>Resets</dt>
                <dd className="text-foreground">{formatDay(credits.nextResetAt)}</dd>
              </div>
            ) : null}
          </dl>
        </>
      )}
    </Card>
  );
}

export default function Credits() {
  return (
    <NotraView<Output>
      title="AI credits"
      isEmpty={(output) => output.credits === null}
      emptyMessage="No credit balance or included plan was reported for this workspace."
      emptyHint="This doesn't mean usage is unlimited. Check billing in the Notra dashboard."
    >
      {(output) => {
        const credits = output.credits!;
        if (isBalance(credits)) return <BalanceCard credits={credits} />;
        return (
          <Card>
            <p className="text-muted-foreground text-xs">Included AI</p>
            <p className="mt-1.5 text-2xl leading-none font-semibold tracking-tight">
              {credits.unlimited ? "Unlimited" : "Included quota"}
            </p>
            <p className="text-muted-foreground mt-2 text-xs">
              {credits.unlimited
                ? `The ${credits.plan} plan has no limit on long-form posts, images and GEO answers.`
                : `Covered by the ${credits.plan} plan, with limited quotas.`}{" "}
              Other features can still have their own limits or cost extra.
            </p>
          </Card>
        );
      }}
    </NotraView>
  );
}
