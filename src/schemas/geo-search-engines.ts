import * as z from "zod";
import { projectIdSchema } from "./geo-fields.js";

const positionBoundSchema = z.number().int().min(1).optional();
const searchType = z.enum(["web", "image", "video", "news", "discover", "googleNews"]);
const dimension = z.enum(["query", "page", "country", "device", "searchAppearance", "date"]);
const comparison = z.enum(["previous_period", "previous_year"]);
const ranking = {
  projectId: projectIdSchema,
  days: z.int().min(1).max(90).optional(),
  limit: z.int().min(1).max(100).optional(),
};
export const decliningPagesSchema = z.strictObject({
  ...ranking,
  compare: comparison.optional(),
  type: searchType.optional(),
  minClicks: positionBoundSchema,
});
export const opportunitiesSchema = z
  .strictObject({
    ...ranking,
    minPosition: positionBoundSchema,
    maxPosition: positionBoundSchema,
    minImpressions: positionBoundSchema,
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
    }, "Provide a public page URL without credentials"),
  fresh: z.boolean().optional(),
});
export const searchAnalyticsSchema = z
  .strictObject({
    projectId: projectIdSchema,
    dimensions: z.array(dimension).min(1).max(4).optional(),
    type: searchType.optional(),
    dataState: z.enum(["final", "all"]).optional(),
    days: z.int().min(1).max(480).optional(),
    startDate: z.iso.date().optional(),
    endDate: z.iso.date().optional(),
    compare: z.enum(["none", ...comparison.options]).optional(),
    filters: z
      .array(
        z.strictObject({
          dimension: dimension.exclude(["date"]),
          operator: z
            .enum(["equals", "notEquals", "contains", "notContains", "includingRegex", "excludingRegex"])
            .optional(),
          expression: z.string().min(1).max(4096),
        }),
      )
      .max(5)
      .optional(),
    rowLimit: z.int().min(1).max(5000).optional(),
    startRow: z.int().min(0).max(100000).optional(),
  })
  .refine(
    ({ startDate, endDate }) => (!startDate && !endDate) || (startDate && endDate && startDate <= endDate),
    "Provide both dates in order or neither",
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
  .object({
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
