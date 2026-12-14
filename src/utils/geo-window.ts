import { GEO_DAILY_SERIES_DEFAULT_DAYS } from "../constants/geo.js";

export function withDailySeriesDefault<T extends { days?: number; from?: string }>(params: T): T {
  return params.days === undefined && params.from === undefined
    ? { ...params, days: GEO_DAILY_SERIES_DEFAULT_DAYS }
    : params;
}
