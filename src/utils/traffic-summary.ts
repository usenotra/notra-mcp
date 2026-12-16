import type { GeoTrafficOverviewResponse } from "../types/geo-traffic.js";
import type { GeoTrafficJourneyStatsResponse } from "../types/geo-web-analytics.js";

export function dailyTraffic(points: GeoTrafficOverviewResponse["points"]) {
  const totals = new Map<string, (typeof points)[number]>();
  for (const point of points) {
    const key = `${point.day}:${point.visitorType}`;
    const total = totals.get(key);
    if (total) total.visits += point.visits;
    else totals.set(key, { ...point, source: "all" });
  }
  return [...totals.values()];
}

export function journeyTotals(sources: GeoTrafficJourneyStatsResponse["sources"]) {
  const groups = new Map<string, (typeof sources)[number]>();
  for (const row of sources) {
    const total = groups.get(row.visitorType);
    if (!total) {
      groups.set(row.visitorType, { ...row, source: "all", daily: row.daily.map((day) => ({ ...day })) });
      continue;
    }
    total.journeys += row.journeys;
    total.previousJourneys += row.previousJourneys;
    total.pages += row.pages;
    total.singleFetch += row.singleFetch;
    total.deepCrawls += row.deepCrawls;
    if (row.lastSeenAt && (!total.lastSeenAt || row.lastSeenAt > total.lastSeenAt)) total.lastSeenAt = row.lastSeenAt;
    const days = new Map(total.daily.map((point) => [point.day, point]));
    for (const point of row.daily) {
      const current = days.get(point.day);
      if (current) current.journeys += point.journeys;
      else total.daily.push({ ...point });
    }
  }
  return [...groups.values()];
}
