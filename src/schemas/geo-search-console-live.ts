import * as z from "zod";
import { projectIdSchema } from "./geo-fields.js";

const DIMENSIONS = ["query", "page", "country", "device", "searchAppearance", "date"] as const;
const SEARCH_TYPES = ["web", "image", "video", "news", "discover", "googleNews"] as const;
const FILTER_DIMENSIONS = ["query", "page", "country", "device", "searchAppearance"] as const;
const FILTER_OPERATORS = [
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "includingRegex",
  "excludingRegex",
] as const;

const isoDate = z.iso.date("Expected a valid YYYY-MM-DD date");

const searchTypeSchema = z
  .enum(SEARCH_TYPES)
  .optional()
  .describe(
    "Google surface: web (the All tab, default), image, video, news (the News tab), discover or googleNews. Discover and Google News have no queries.",
  );

export const querySearchConsoleSchema = z
  .object({
    projectId: projectIdSchema,
    dimensions: z
      .array(z.enum(DIMENSIONS))
      .min(1)
      .max(4)
      .optional()
      .describe(
        "Group rows by these, in order. Defaults to [query]. Use [date] for a daily trend, [page] for pages. searchAppearance only works on its own; to break one appearance down, filter by it instead.",
      ),
    type: searchTypeSchema,
    dataState: z
      .enum(["final", "all"])
      .optional()
      .describe(
        "final (default) counts only finished days, about 3 days behind. all adds the last days while Google still fills them in.",
      ),
    days: z
      .number()
      .int()
      .min(1)
      .max(480)
      .optional()
      .describe("Days to read, ending at the latest day. Defaults to 28."),
    startDate: isoDate.optional().describe("Fixed window start (Pacific Time). Set together with endDate."),
    endDate: isoDate.optional().describe("Fixed window end. Set together with startDate."),
    compare: z
      .enum(["none", "previous_period", "previous_year"])
      .optional()
      .describe(
        "Add each row's previous metrics from the same number of days right before, or the same days 52 weeks earlier. Not with the date dimension.",
      ),
    filters: z
      .array(
        z.object({
          dimension: z.enum(FILTER_DIMENSIONS),
          operator: z.enum(FILTER_OPERATORS).optional().describe("Defaults to equals. Regex operators use RE2."),
          expression: z
            .string()
            .min(1)
            .max(4096)
            .describe("country: ISO 3166-1 alpha-3 such as DEU. device: DESKTOP, MOBILE or TABLET."),
        }),
      )
      .max(5)
      .optional()
      .describe("Up to 5 filters that all have to match, such as page contains /blog/."),
    rowLimit: z
      .number()
      .int()
      .min(1)
      .max(5000)
      .optional()
      .describe("Rows per page, up to 5000 (1000 with compare). Defaults to 100."),
    startRow: z.number().int().min(0).max(100_000).optional().describe("Pass the previous result's nextStartRow."),
  })
  .refine(({ startDate, endDate }) => Boolean(startDate) === Boolean(endDate), {
    message: "Set both startDate and endDate, or neither",
    path: ["startDate"],
  })
  .refine(({ compare, rowLimit }) => !compare || compare === "none" || (rowLimit ?? 100) <= 1000, {
    message: "With compare, rowLimit can be at most 1000; page with startRow for more",
    path: ["rowLimit"],
  })
  .refine(({ compare, dimensions }) => !compare || compare === "none" || !dimensions?.includes("date"), {
    message: "compare can't be used with the date dimension",
    path: ["compare"],
  })
  .refine(({ dimensions }) => !dimensions?.includes("searchAppearance") || dimensions.length === 1, {
    message: "searchAppearance only works as the only dimension; filter by it to break one appearance down",
    path: ["dimensions"],
  });

export const listDecliningPagesSchema = z.object({
  projectId: projectIdSchema,
  days: z.number().int().min(1).max(90).optional().describe("Window length in days. Defaults to 28."),
  compare: z
    .enum(["previous_period", "previous_year"])
    .optional()
    .describe("previous_period (default) or previous_year, which avoids seasonal dips."),
  type: searchTypeSchema,
  minClicks: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Only pages with at least this many clicks in the earlier window. Defaults to 10."),
  limit: z.number().int().min(1).max(100).optional().describe("Defaults to 25."),
});

export const listOpportunitiesSchema = z
  .object({
    projectId: projectIdSchema,
    days: z.number().int().min(1).max(90).optional().describe("Defaults to 28."),
    minPosition: z.number().int().min(1).optional().describe("Defaults to 5."),
    maxPosition: z
      .number()
      .int()
      .min(1)
      .optional()
      .describe("Defaults to 15. Positions are averages, so 15 includes 15.9."),
    minImpressions: z.number().int().min(1).optional().describe("Defaults to 100."),
    limit: z.number().int().min(1).max(100).optional().describe("Defaults to 25."),
  })
  .refine(({ minPosition = 5, maxPosition = 15 }) => minPosition <= maxPosition, {
    message: "maxPosition must be greater than or equal to minPosition (defaults 5 and 15)",
    path: ["maxPosition"],
  });

export const inspectUrlSchema = z.object({
  projectId: projectIdSchema,
  url: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .describe("Full URL to inspect. It has to belong to the project's Search Console property."),
  fresh: z
    .boolean()
    .optional()
    .describe(
      "Ask Google again instead of using the 12-hour cache. Spends the property's daily inspection budget; only use it after the site changed.",
    ),
});
