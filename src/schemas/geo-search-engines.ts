import * as z from "zod";
import { projectIdSchema } from "./geo-fields.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";

const unavailable = apiResponsePropertySchema("getGeoSearchConsoleSitemaps", "unavailable");
export const searchConsoleOutput = apiObjectOutputSchema("getGeoSearchConsole").extend({ unavailable });
export const aiPerformanceOutput = apiObjectOutputSchema("getGeoSearchConsoleAiPerformance").extend({ unavailable });

const positionBoundSchema = z.number().int().min(1).optional();
const searchType = z.enum(["web", "image", "video", "news", "discover", "googleNews"]);
const dimension = z.enum(["query", "page", "country", "device", "searchAppearance", "date"]);
const comparison = z.enum(["previous_period", "previous_year"]);
const ranking = {
  projectId: projectIdSchema,
  days: z
    .int()
    .min(1)
    .max(90)
    .optional()
    .describe("Window length in days, ending at the latest final day. Defaults to 28."),
  limit: z.int().min(1).max(100).optional().describe("Rows to return. Defaults to 25."),
};
export const decliningPagesSchema = z.strictObject({
  ...ranking,
  compare: comparison.optional().describe("previous_period (default) or previous_year, which rules out seasonal dips."),
  type: searchType.optional().describe("Google surface. Defaults to web."),
  minClicks: positionBoundSchema.describe(
    "Only pages with at least this many clicks in the earlier window. Defaults to 10.",
  ),
});
export const opportunitiesSchema = z
  .strictObject({
    ...ranking,
    minPosition: positionBoundSchema.describe("Lowest average position to include. Defaults to 5."),
    maxPosition: positionBoundSchema.describe("Highest average position to include; 15 includes 15.9. Defaults to 15."),
    minImpressions: positionBoundSchema.describe("Only pairs with at least this many impressions. Defaults to 100."),
  })
  .refine(
    ({ minPosition, maxPosition }) => (minPosition ?? 5) <= (maxPosition ?? 15),
    "Invalid position range (defaults: 5–15)",
  );
export const inspectUrlSchema = z.strictObject({
  projectId: projectIdSchema,
  url: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .refine((value) => {
      if (!URL.canParse(value)) return false;
      const parsed = new URL(value);
      return !parsed.username && !parsed.password;
    }, "Provide a public page URL without credentials")
    .describe("Full URL of a page on the project's Search Console property."),
  fresh: z
    .boolean()
    .optional()
    .describe(
      "Skip the 12-hour cache. Spends the property's daily inspection budget; only use it after the page changed.",
    ),
});
export const searchAnalyticsSchema = z
  .strictObject({
    projectId: projectIdSchema,
    dimensions: z
      .array(dimension)
      .min(1)
      .max(4)
      .optional()
      .describe(
        "Group rows by these, in order. Defaults to [query]; Discover and googleNews need them set, without query. [date] gives a daily trend; [query] with a page filter shows what one page ranks for. searchAppearance only works alone.",
      ),
    type: searchType
      .optional()
      .describe("Google surface. Defaults to web (the All tab). Discover and googleNews have no queries."),
    dataState: z
      .enum(["final", "all"])
      .optional()
      .describe("final (default) counts finished days, about 3 days behind; all adds days Google is still filling in."),
    days: z.int().min(1).max(480).optional().describe("Days to read, ending at the latest day. Defaults to 28."),
    startDate: z.iso.date().optional().describe("Fixed window start in Pacific Time. Set together with endDate."),
    endDate: z.iso.date().optional().describe("Fixed window end in Pacific Time. Set together with startDate."),
    compare: z
      .enum(["none", ...comparison.options])
      .optional()
      .describe(
        "none (default) adds nothing; previous_period adds each row's metrics from the period right before, previous_year from the same days 52 weeks earlier. A comparison allows up to 1000 rows and no date dimension.",
      ),
    filters: z
      .array(
        z.strictObject({
          dimension: dimension.exclude(["date"]).describe("Dimension the filter checks"),
          operator: z
            .enum(["equals", "notEquals", "contains", "notContains", "includingRegex", "excludingRegex"])
            .optional()
            .describe(
              "How the dimension's value is compared with expression; equals when left out. The regex operators take RE2 syntax.",
            ),
          expression: z
            .string()
            .min(1)
            .max(4096)
            .describe(
              "Value to compare against, such as /blog/, an ISO alpha-3 country code like DEU, or DESKTOP, MOBILE or TABLET for device",
            ),
        }),
      )
      .max(5)
      .optional()
      .describe(
        "Up to 5 filters that all have to match, such as page contains /blog/. Country uses ISO alpha-3 codes, returned in lowercase (deu).",
      ),
    rowLimit: z
      .int()
      .min(1)
      .max(5000)
      .optional()
      .describe("Requested rows. Returns up to 100 at a time; defaults to 25. Page with nextStartRow."),
    startRow: z.int().min(0).max(100000).optional().describe("Pass the previous result's nextStartRow."),
  })
  .refine(
    ({ startDate, endDate }) => Boolean(startDate) === Boolean(endDate),
    "Provide both start_date and end_date or neither",
  )
  .refine(
    ({ startDate, endDate }) => !startDate || !endDate || startDate <= endDate,
    "start_date must not be after end_date",
  )
  .refine(
    ({ dimensions }) => !dimensions?.includes("searchAppearance") || dimensions.length === 1,
    "Group by searchAppearance alone",
  )
  .refine(
    ({ compare, dimensions, rowLimit }) =>
      !compare || compare === "none" || (!dimensions?.includes("date") && (rowLimit ?? 100) <= 1000),
    "Comparisons support up to 1000 rows and no date dimension",
  )
  .refine(
    ({ type, dimensions, filters }) =>
      (type !== "discover" && type !== "googleNews") ||
      (dimensions && !dimensions.includes("query") && !filters?.some((filter) => filter.dimension === "query")),
    "Discover and Google News require non-query dimensions and filters",
  );

export const getGeoSearchConsoleSchema = z
  .strictObject({
    projectId: projectIdSchema,
    minPosition: positionBoundSchema.describe(
      "Only return queries whose average position is at least this, such as 5. Omit for no lower bound.",
    ),
    maxPosition: positionBoundSchema.describe(
      "Only return queries whose average position is at most this. Positions are averages, so 20 includes 20.9. Use minPosition 5 and maxPosition 20 for queries close to the top of page one. Omit for no upper bound.",
    ),
  })
  .refine(
    ({ minPosition, maxPosition }) =>
      minPosition === undefined || maxPosition === undefined || minPosition <= maxPosition,
    { message: "maxPosition must be greater than or equal to minPosition", path: ["maxPosition"] },
  );
