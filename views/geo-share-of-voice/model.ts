import { seriesColor, type Theme } from "../shared/palette";

export type Metric = "visibility" | "share";

export type Output = {
  configured: boolean;
  totalBrands: number;
  totalMentions: number;
  points: { brand: string; mentions: number; share: number }[];
  otherBrands: { mentions: number; share: number; count: number };
};

export type Trend = {
  days: string[];
  brands: { brand: string; mentions: number[] }[];
  totals?: number[];
  checks: number[] | null;
};

export type BrandRow = {
  key: string;
  brand: string;
  color: string;
  share: number;
  shareDelta: number | null;
  visibility: number | null;
  visibilityDelta: number | null;
};

type ChartData = { days: string[]; values: Map<string, number[]> };

export type ShareOfVoiceModel = {
  brands: BrandRow[];
  share: ChartData;
  visibility: ChartData | null;
};

const TREND_META_KEY = "notra/shareOfVoiceTrend";
const MIN_SETTLED_DAYS = 2;

function isTrend(value: unknown): value is Trend {
  if (typeof value !== "object" || value === null) return false;
  const trend = value as Partial<Trend>;
  return Array.isArray(trend.days) && Array.isArray(trend.brands);
}

export function readTrend(meta: Record<string, unknown> | undefined): Trend | null {
  const trend = meta?.[TREND_META_KEY];
  return isTrend(trend) ? trend : null;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function halves(indexes: number[], days: string[]): { previous: number[]; current: number[] } | null {
  const today = todayUtc();
  const settled = indexes.filter((index) => days[index] < today);
  if (settled.length < MIN_SETTLED_DAYS) return null;
  const mid = Math.floor(settled.length / 2);
  return { previous: settled.slice(0, mid), current: settled.slice(mid) };
}

function sumAt(values: number[], indexes: number[]): number {
  return indexes.reduce((total, index) => total + (values[index] ?? 0), 0);
}

function rateDelta(
  numerator: number[],
  denominator: number[],
  window: { previous: number[]; current: number[] } | null,
): number | null {
  if (!window) return null;
  const previousTotal = sumAt(denominator, window.previous);
  const currentTotal = sumAt(denominator, window.current);
  if (previousTotal === 0 || currentTotal === 0) return null;
  return sumAt(numerator, window.current) / currentTotal - sumAt(numerator, window.previous) / previousTotal;
}

export function buildShareOfVoiceModel(output: Output, trend: Trend | null, theme: Theme): ShareOfVoiceModel {
  const ranked = [...output.points].sort((a, b) => b.mentions - a.mentions);
  const days = trend?.days ?? [];
  const mentionsOf = new Map(trend?.brands.map((brand) => [brand.brand, brand.mentions]) ?? []);
  const series = ranked.map((point) => mentionsOf.get(point.brand) ?? days.map(() => 0));
  const totals =
    trend?.totals?.length === days.length
      ? trend.totals
      : days.map((_, index) => series.reduce((total, values) => total + (values[index] ?? 0), 0));
  const checks = trend?.checks ?? null;
  const answered = checks
    ? series.map((values) => values.map((value, index) => Math.min(value, checks[index] ?? 0)))
    : null;

  const mentionDays = days.flatMap((_, index) => (totals[index] > 0 ? [index] : []));
  const checkDays = checks ? days.flatMap((_, index) => ((checks[index] ?? 0) > 0 ? [index] : [])) : [];
  const shareWindow = halves(mentionDays, days);
  const checkWindow = halves(checkDays, days);
  const totalChecks = checks ? sumAt(checks, checkDays) : 0;

  const brands = ranked.map((point, rank) => ({
    key: `brand-${rank}`,
    brand: point.brand,
    color: seriesColor(rank, theme),
    share: point.share,
    shareDelta: rateDelta(series[rank], totals, shareWindow),
    visibility: answered && totalChecks > 0 ? sumAt(answered[rank], checkDays) / totalChecks : null,
    visibilityDelta: answered && checks ? rateDelta(answered[rank], checks, checkWindow) : null,
  }));

  const share: ChartData = {
    days: mentionDays.map((index) => days[index]),
    values: new Map(
      brands.map((brand, rank) => [
        brand.key,
        mentionDays.map((index) => (totals[index] > 0 ? series[rank][index] / totals[index] : 0)),
      ]),
    ),
  };
  const visibility: ChartData | null =
    answered && checks && checkDays.length > 0
      ? {
          days: checkDays.map((index) => days[index]),
          values: new Map(
            brands.map((brand, rank) => [
              brand.key,
              checkDays.map((index) => answered[rank][index] / (checks[index] ?? 1)),
            ]),
          ),
        }
      : null;

  return { brands, share, visibility };
}
