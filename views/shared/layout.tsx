import { Alert02Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { cn } from "cn";
import { ErrorBoundary, useOpenExternal, useSendFollowUp, useToolContext, useViewTheme } from "mcp-use/react";
import { useEffect, useState, type ReactNode } from "react";
import { InstrumentEmpty, InstrumentModule } from "@/components/card/components/instrument-module";
import { Shimmer } from "@/components/shimmer/components/shimmer";
import { change, formatPercent } from "./format";
import type { Theme } from "./palette";
import "./styles.css";

type ViewProps<T> = {
  title: string;
  subtitle?: (output: T, input: Record<string, unknown> | undefined) => string | undefined;
  isEmpty?: (output: T) => boolean;
  emptyMessage?: string | ((output: T) => string);
  emptyHint?: string | ((output: T) => string);
  children: (output: T, theme: Theme, meta: Record<string, unknown> | undefined) => ReactNode;
};

export function NotraView<T>(props: ViewProps<T>) {
  const theme = useViewTheme();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.style.colorScheme = theme;
  }, [theme]);
  return (
    <main className="notra-view bg-background text-foreground flex min-h-full flex-col gap-3 p-4 font-sans antialiased">
      <ErrorBoundary>
        <ViewBody {...props} theme={theme} />
      </ErrorBoundary>
    </main>
  );
}

function ViewBody<T>({
  title,
  subtitle,
  isEmpty,
  emptyMessage,
  emptyHint,
  children,
  theme,
}: ViewProps<T> & { theme: Theme }) {
  const context = useToolContext();

  let body: ReactNode;
  let detail: string | undefined;
  if (context.status === "pending") {
    body = <LoadingState />;
  } else if (context.status === "error") {
    body = <ErrorState message={context.error.message} />;
  } else {
    const output = context.toolOutput as T;
    detail = subtitle?.(output, context.toolInput as Record<string, unknown> | undefined);
    const message = typeof emptyMessage === "function" ? emptyMessage(output) : emptyMessage;
    body =
      isEmpty?.(output) === true ? (
        <State
          message={message ?? "No data for this period yet."}
          hint={typeof emptyHint === "function" ? emptyHint(output) : emptyHint}
        />
      ) : (
        children(output, theme, context.meta)
      );
  }

  return (
    <>
      <header className="flex items-start justify-between gap-3 px-1">
        <div className="min-w-0">
          <h1 className="text-foreground truncate text-base font-semibold tracking-tight">{title}</h1>
          {detail ? (
            <p className="text-muted-foreground mt-0.5 truncate text-xs" title={detail}>
              {detail}
            </p>
          ) : null}
        </div>
        <span className="text-muted-foreground shrink-0 pt-1 text-xs">Notra</span>
      </header>
      {body}
    </>
  );
}

/** Placeholder rows that pulse while the tool runs, sized like a KPI strip and a chart. */
function LoadingState() {
  return (
    <div className="flex flex-col gap-3" aria-busy aria-live="polite">
      <Shell>
        <div className="grid grid-cols-2 gap-px">
          {[0, 1].map((index) => (
            <div key={index} className="px-4 py-3.5">
              <div className="nv-skeleton h-3 w-16" />
              <div className="nv-skeleton mt-2.5 h-6 w-20" />
            </div>
          ))}
        </div>
      </Shell>
      <Shell className="flex min-h-36 items-center justify-center">
        <p className="text-muted-foreground text-sm">
          <Shimmer>Loading from Notra</Shimmer>
        </p>
      </Shell>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <Shell>
      <div role="alert" className="flex min-h-32 flex-col items-center justify-center gap-2 px-6 py-6 text-center">
        <HugeiconsIcon icon={Alert02Icon} size={18} className="text-[var(--down)]" aria-hidden />
        <p className="text-foreground text-sm font-medium">Couldn't load this view</p>
        <p className="text-muted-foreground max-w-md text-xs leading-relaxed break-words">{message}</p>
      </div>
    </Shell>
  );
}

export function State({ message, hint, busy = false }: { message: string; hint?: string; busy?: boolean }) {
  return (
    <Shell>
      <InstrumentEmpty
        message={message}
        busy={busy}
        className="min-h-32 px-6"
        action={hint ? <p className="text-muted-foreground max-w-sm text-xs">{hint}</p> : undefined}
      />
    </Shell>
  );
}

export function Shell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className="border-shell-border bg-shell rounded-2xl border p-0.5">
      <div
        className={cn(
          "border-table-card-border bg-table-card shadow-table-card overflow-hidden rounded-[14px] border",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Change against the previous period. `points` shows an absolute difference
 * for rates and scores (`+6 pts`), otherwise a relative change (`+12%`).
 */
function Delta({
  current,
  previous,
  lowerIsBetter = false,
  points = false,
  chip = false,
  note = "Change against the previous period of the same length",
}: {
  current: number;
  previous: number | null | undefined;
  lowerIsBetter?: boolean;
  points?: boolean;
  chip?: boolean;
  note?: string;
}) {
  if (previous === null || previous === undefined) return null;
  const value = points ? current - previous : change(current, previous);
  if (value === null || (points ? Math.abs(value) < 0.5 : Math.abs(value) < 0.005)) return null;
  const better = lowerIsBetter ? -value : value;
  const sign = value > 0 ? "+" : "−";
  const text = points ? `${sign}${Math.round(Math.abs(value))} pts` : `${sign}${formatPercent(Math.abs(value))}`;
  return (
    <span
      className={cn(
        "text-xs font-medium whitespace-nowrap tabular-nums",
        better > 0 ? "text-[var(--up)]" : "text-[var(--down)]",
        chip && "rounded-md px-1.5 py-0.5",
        chip && (better > 0 ? "bg-[var(--up-bg)]" : "bg-[var(--down-bg)]"),
      )}
      title={note}
    >
      {text}
    </span>
  );
}

export type KpiItem = {
  label: string;
  value: string;
  current?: number;
  previous?: number | null;
  lowerIsBetter?: boolean;
  points?: boolean;
  note?: string;
  hint?: string;
};

const KPI_COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-1 @md:grid-cols-3",
  4: "grid-cols-2 @xl:grid-cols-4",
  5: "grid-cols-2 @xl:grid-cols-5",
  6: "grid-cols-2 @md:grid-cols-3",
};

export function Kpis({ items }: { items: KpiItem[] }) {
  const odd = items.length % 2 === 1 && items.length > 3;
  return (
    <Shell className="@container">
      <dl className={cn("bg-table-row-border grid gap-px", KPI_COLUMNS[items.length] ?? "grid-cols-2")}>
        {items.map((item, index) => (
          <div
            className={cn(
              "bg-table-card min-w-0 px-4 py-3.5",
              odd && index === items.length - 1 && "col-span-2 @xl:col-span-1",
            )}
            key={item.label}
          >
            <dt className="text-muted-foreground truncate text-xs" title={item.hint}>
              {item.label}
            </dt>
            <dd className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">{item.value}</span>
              {item.current !== undefined ? (
                <Delta
                  current={item.current}
                  previous={item.previous}
                  lowerIsBetter={item.lowerIsBetter}
                  points={item.points}
                  note={item.note}
                />
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </Shell>
  );
}

export function Card({
  title,
  footer,
  readout,
  children,
}: {
  title?: string;
  footer?: ReactNode;
  readout?: ReactNode;
  children: ReactNode;
}) {
  const content = (
    <>
      {children}
      {footer ? <p className="text-muted-foreground mt-3 text-xs">{footer}</p> : null}
    </>
  );
  if (!title) return <Shell className="p-4">{content}</Shell>;
  return (
    <InstrumentModule
      eyebrow={title}
      readout={readout}
      variant="table-compact"
      className="flex-none"
      bodyClassName="p-4"
    >
      {content}
    </InstrumentModule>
  );
}

export type Tone = "neutral" | "good" | "warn" | "bad" | "accent";

const TONE_CLASSES: Record<Tone, string> = {
  neutral: "border-border text-muted-foreground",
  good: "border-transparent bg-[var(--up-bg)] text-[var(--up)]",
  warn: "border-transparent bg-[var(--warn-bg)] text-[var(--warn)]",
  bad: "border-transparent bg-[var(--down-bg)] text-[var(--down)]",
  accent: "border-transparent bg-primary/12 text-[var(--accent-text)]",
};

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
      )}
    >
      {children}
    </span>
  );
}

/** Opens a link through the host, which shows its own confirmation where it has one. */
export function ExternalLink({
  href,
  children,
  className,
  wrap = false,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  wrap?: boolean;
}) {
  const openExternal = useOpenExternal();
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn(
        "text-foreground hover:text-primary inline-flex min-w-0 items-center gap-1 font-medium underline-offset-2 hover:underline focus-visible:underline",
        className,
      )}
      onClick={(event) => {
        event.preventDefault();
        openExternal({ url: href }).catch(() => window.open(href, "_blank", "noopener"));
      }}
    >
      <span className={wrap ? "[overflow-wrap:anywhere]" : "truncate"}>{children}</span>
      <HugeiconsIcon icon={ArrowUpRight01Icon} size={12} className="shrink-0 opacity-60" aria-hidden />
    </a>
  );
}

/** Puts a prompt into the chat so the assistant carries out the next step. */
export function FollowUp({ prompt, children }: { prompt: string; children: ReactNode }) {
  const sendFollowUp = useSendFollowUp();
  const [sent, setSent] = useState(false);
  return (
    <button
      type="button"
      disabled={sent}
      title={prompt}
      onClick={() => {
        setSent(true);
        sendFollowUp({ prompt }).catch(() => setSent(false));
      }}
      className="border-border text-foreground hover:bg-muted focus-visible:ring-ring inline-flex shrink-0 items-center rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60"
    >
      {sent ? "Asked" : children}
    </button>
  );
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "neutral" }) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-xl px-3.5 py-2.5 text-xs leading-relaxed",
        tone === "warn" ? "bg-[var(--warn-bg)] text-[var(--warn)]" : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </div>
  );
}
