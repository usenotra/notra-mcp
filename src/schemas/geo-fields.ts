import * as z from "zod";
import { GEO_DAILY_SERIES_DEFAULT_DAYS, GEO_DAILY_SERIES_MAX_DAYS } from "../constants/geo.js";

export const geoResourceIdSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[A-Za-z0-9_-]{1,100}$/);

export const projectIdSchema = geoResourceIdSchema.describe(
  "ID of the GEO project to work in. Get it from list_projects.",
);

const geoDaySchema = z.iso.date("Expected a valid YYYY-MM-DD date");

export const geoWindowShape = {
  days: z
    .number()
    .int()
    .min(1)
    .max(365)
    .optional()
    .describe(
      "Rolling reporting window in days. Ignored when from is set. Omit days and from to use the default window stated in the tool description.",
    ),
  from: geoDaySchema
    .optional()
    .describe("First day of a fixed reporting window. Set it together with to; it replaces the rolling days window."),
  to: geoDaySchema
    .optional()
    .describe("Last day of a fixed reporting window. Set it together with from; it replaces the rolling days window."),
};

const DAY_MS = 24 * 60 * 60 * 1000;

export const geoDailySeriesWindowShape = {
  days: z
    .number()
    .int()
    .min(1)
    .max(GEO_DAILY_SERIES_MAX_DAYS)
    .optional()
    .describe(
      `Rolling reporting window in days, up to ${GEO_DAILY_SERIES_MAX_DAYS}. Ignored when from is set. Defaults to ${GEO_DAILY_SERIES_DEFAULT_DAYS} when days and from are both left out.`,
    ),
  from: geoDaySchema
    .optional()
    .describe(
      `First day of a fixed reporting window of up to ${GEO_DAILY_SERIES_MAX_DAYS} days. Set it together with to. For longer history, call again with the next window.`,
    ),
  to: geoDaySchema
    .optional()
    .describe("Last day of a fixed reporting window. Set it together with from; it replaces the rolling days window."),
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
