import { GEO_SHARE_OF_VOICE_VIEW_META_KEY } from "../constants/geo.js";
import type {
  GeoCompetitorShareParams,
  GeoCompetitorShareSummary,
  GeoVisibilityCompetitorShareResponse,
} from "../types/geo-visibility.js";
import { RESULT_PAGE_BYTES } from "../constants/results.js";
import { pageStart, takeBytes } from "./pagination.js";
import { shareOfVoiceViewMeta } from "./geo-share-of-voice-view.js";

function shareOf(mentions: number, total: number): number {
  return total === 0 ? 0 : Math.round((mentions / total) * 10_000) / 10_000;
}

export function competitorMentionCounts(response: GeoVisibilityCompetitorShareResponse): Map<string, number> {
  // The API caps points and its trend denominator at 50 brands. Only timeseries includes every brand.
  const counts = new Map(response.points.map(({ brand, mentions }) => [brand, mentions]));
  const leaders = new Set(counts.keys());
  for (const { brand, mentions } of response.timeseries) {
    if (!leaders.has(brand)) counts.set(brand, (counts.get(brand) ?? 0) + mentions);
  }
  return counts;
}

export function summarizeCompetitorShare(
  response: GeoVisibilityCompetitorShareResponse,
  { brands, limit, cursor, includeTrends }: GeoCompetitorShareParams,
  checks: GeoVisibilityCompetitorShareResponse["checksByDay"] | null,
) {
  const counts = competitorMentionCounts(response);
  const domains = new Map(response.points.map(({ brand, domain }) => [brand, domain]));
  let totalMentions = 0;
  for (const mentions of counts.values()) totalMentions += mentions;
  const wanted = brands && new Set(brands.map((brand) => brand.toLowerCase()));
  const matches = [...counts]
    .filter(([brand]) => !wanted || wanted.has(brand.toLowerCase()))
    .sort((left, right) => right[1] - left[1]);
  const start = pageStart(cursor, matches.length);
  const ranked = matches.slice(start, start + limit);
  const returned = new Set(ranked.map(([brand]) => brand));

  const data: GeoCompetitorShareSummary = {
    nextCursor: null,
    configured: response.configured,
    totalBrands: counts.size,
    totalMentions,
    points: ranked.map(([brand, mentions]) => ({
      brand,
      domain: domains.get(brand) ?? null,
      mentions,
      share: shareOf(mentions, totalMentions),
    })),
    otherBrands: { count: 0, mentions: 0, share: 0 },
    ...(includeTrends ? { timeseries: response.timeseries.filter((point) => returned.has(point.brand)) } : {}),
    organization: response.organization,
  };
  const viewMeta = shareOfVoiceViewMeta(response, data, checks);
  if (data.timeseries) {
    const trend = viewMeta[GEO_SHARE_OF_VOICE_VIEW_META_KEY];
    for (const [index, point] of data.points.entries()) {
      point.trend = trend.days.flatMap((day, i) =>
        trend.totals[i] ? [{ day, value: shareOf(trend.brands[index].mentions[i], trend.totals[i]) }] : [],
      );
    }
    // Keep each brand's daily rows, trend and chart series on the same page.
    const daily = new Map<string, typeof data.timeseries>();
    for (const row of data.timeseries) {
      const rows = daily.get(row.brand);
      if (rows) rows.push(row);
      else daily.set(row.brand, [row]);
    }
    const size = takeBytes(
      data.points.map((point, i) => [point, daily.get(point.brand), trend.brands[i]]),
      RESULT_PAGE_BYTES,
    ).length;
    for (const { brand } of data.points.splice(size)) returned.delete(brand);
    trend.brands.length = size;
    data.timeseries = data.timeseries.filter((row) => returned.has(row.brand));
  }
  const end = start + data.points.length;
  data.nextCursor = end < matches.length ? String(end) : null;
  const remaining = totalMentions - data.points.reduce((sum, point) => sum + point.mentions, 0);
  data.otherBrands = {
    count: counts.size - data.points.length,
    mentions: remaining,
    share: shareOf(remaining, totalMentions),
  };
  return { data, viewMeta };
}
