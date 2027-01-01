import * as z from "zod";
import { GEO_DAILY_SERIES_DEFAULT_DAYS, GEO_DAILY_SERIES_MAX_DAYS } from "../constants/geo.js";

export const geoResourceIdSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[A-Za-z0-9_-]{1,100}$/);

export const projectIdSchema = geoResourceIdSchema.describe("GEO project ID from list_projects.");

export const geoDaySchema = z.iso.date("Expected a valid YYYY-MM-DD date");

export const geoWindowShape = {
  days: z
    .number()
    .int()
    .min(1)
    .max(365)
    .optional()
    .describe("Rolling days. Omit days and from for the tool's default. Ignored with from."),
  from: geoDaySchema.optional().describe("First day. Set with to instead of days."),
  to: geoDaySchema.optional().describe("Last day. Set with from instead of days."),
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const geoDailySeriesWindowShape = {
  days: z
    .number()
    .int()
    .min(1)
    .max(GEO_DAILY_SERIES_MAX_DAYS)
    .optional()
    .describe(`Rolling days through today (default ${GEO_DAILY_SERIES_DEFAULT_DAYS}). Ignored with from.`),
  from: geoDaySchema
    .optional()
    .describe(`First day. Pair with to for up to ${GEO_DAILY_SERIES_MAX_DAYS} days. Repeat for longer history.`),
  to: geoWindowShape.to,
};

export function checkDailySeriesWindow({ from, to }: { from?: string; to?: string }, ctx: z.RefinementCtx): void {
  if (to && !from) {
    ctx.addIssue({ code: "custom", path: ["from"], message: "Set from together with to" });
    return;
  }
  if (!from) return;
  const end = to ? Date.parse(to) : Date.now();
  const span = Math.floor((end - Date.parse(from)) / DAY_MS) + 1;
  if (span < 1) {
    ctx.addIssue(
      to
        ? { code: "custom", path: ["to"], message: "to must be on or after from" }
        : { code: "custom", path: ["from"], message: "from must not be in the future" },
    );
  } else if (span > GEO_DAILY_SERIES_MAX_DAYS) {
    ctx.addIssue({
      code: "custom",
      path: ["from"],
      message: `The window from ${from} to ${to ?? "today"} spans ${span} days; request at most ${GEO_DAILY_SERIES_MAX_DAYS} days per call and fetch earlier history with another from and to`,
    });
  }
}

export const geoPromptTextSchema = z.string().trim().min(8).max(300);

export const geoShortTextSchema = z.string().trim().min(1).max(128);
