import { GEO_SHARE_OF_VOICE_VIEW_META_KEY } from "../constants/geo.js";
import type {
  GeoCompetitorShareSummary,
  GeoShareOfVoiceViewTrend,
  GeoVisibilityCompetitorShareResponse,
  GeoVisibilityTimeseriesResponse,
} from "../types/geo-visibility.js";

export function shareOfVoiceViewMeta(
  response: GeoVisibilityCompetitorShareResponse,
  summary: GeoCompetitorShareSummary,
  visibility: GeoVisibilityTimeseriesResponse | null,
): Record<string, GeoShareOfVoiceViewTrend> {
  const brands = summary.points.map((point) => point.brand);
  const uniqueDays = new Set<string>();
  for (const point of response.timeseries) uniqueDays.add(point.day);
  for (const point of visibility?.points ?? []) uniqueDays.add(point.day);
  const days = [...uniqueDays].sort();
  const dayIndex = new Map(days.map((day, index) => [day, index]));
  const mentionsOf = new Map(brands.map((brand) => [brand, days.map(() => 0)]));
  const totals = days.map(() => 0);
  for (const point of response.timeseries) {
    const index = dayIndex.get(point.day);
    if (index === undefined) continue;
    totals[index] += point.mentions;
    const values = mentionsOf.get(point.brand);
    if (values) values[index] += point.mentions;
  }
  let checks: number[] | null = null;
  if (visibility) {
    checks = days.map(() => 0);
    for (const point of visibility.points) {
      const index = dayIndex.get(point.day);
      if (index !== undefined) checks[index] += point.checks;
    }
  }
  return {
    [GEO_SHARE_OF_VOICE_VIEW_META_KEY]: {
      days,
      brands: brands.map((brand) => ({ brand, mentions: mentionsOf.get(brand) ?? [] })),
      totals,
      checks,
    },
  };
}
