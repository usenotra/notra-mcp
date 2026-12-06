import type { GeoShoppingSample } from "../types/geo-shopping.js";

/**
 * Share of sampled ChatGPT answers that showed any product. Every shopping
 * rate divides by all sampled answers, so this explains low or empty reports.
 * Rounded like the API's own rates.
 */
export function withTriggerRate<T extends GeoShoppingSample>(report: T): T & { triggerRate: number | null } {
  const triggerRate = report.runs > 0 ? Math.round((report.runsWithProducts / report.runs) * 10_000) / 10_000 : null;
  return { ...report, triggerRate };
}
