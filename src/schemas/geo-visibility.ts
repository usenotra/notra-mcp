import * as z from "zod";
import { pageInput } from "./pagination.js";
import {
  GEO_COMPETITOR_SHARE_DEFAULT_LIMIT,
  GEO_COMPETITOR_SHARE_MAX_LIMIT,
  GEO_MAX_COMPETITORS,
} from "../constants/geo.js";
import { apiObjectOutputSchema, apiResponseDescription, apiResponsePropertySchema } from "../utils/output-schema.js";
import {
  checkDailySeriesWindow,
  geoDailySeriesWindowShape,
  geoDaySchema,
  geoResourceIdSchema,
  geoShortTextSchema,
  geoWindowShape,
  projectIdSchema,
} from "./geo-fields.js";

const geoScanFilter = {
  scanId: geoResourceIdSchema
    .optional()
    .describe(
      "Only count checks from this scan, from list_geo_scans or get_geo_scan, for example to read the latest scan on its own. Omit for every scan in the window.",
    ),
};

export const getGeoVisibilityOverviewSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
  ...geoScanFilter,
});

const overview = apiObjectOutputSchema("getGeoVisibilityOverview");
const engines = overview.shape.engines;
if (!(engines instanceof z.ZodArray && engines.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of visibility engines");
}
export const visibilityEnginesSchema = z
  .array(
    engines.element.extend({
      active: z.boolean().nullable().describe("Currently tracked. Null if project settings are unavailable."),
    }),
  )
  .describe(apiResponseDescription("getGeoVisibilityOverview", "engines"));
export const visibilityOverviewOutputSchema = overview.extend({ engines: visibilityEnginesSchema });

export const getGeoVisibilityTimeseriesSchema = z
  .object({
    projectId: projectIdSchema,
    ...geoDailySeriesWindowShape,
  })
  .superRefine(checkDailySeriesWindow);

export const getGeoVisibilityDaySchema = z
  .strictObject({
    projectId: projectIdSchema,
    day: geoDaySchema.describe("UTC day to explain (YYYY-MM-DD)."),
    from: geoDaySchema
      .optional()
      .describe(
        "First day of the chart's range, which decides which prompts count. Omit from and to for the dashboard's default of 30 days.",
      ),
    to: geoDaySchema.optional().describe("Last day of the chart's range. Set with from."),
    limit: z.number().int().min(1).max(100).default(20).describe("Changed prompts to list. counts always has all."),
  })
  .refine(({ from, to }) => Boolean(from) === Boolean(to), { path: ["from"], message: "Set from and to together" });

export const getGeoContentCitationsSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
});

export const listGeoFanoutsSchema = z.object({
  limit: pageInput.limit.default(100).describe("Maximum queries per page. Defaults to the API's top 100."),
  cursor: pageInput.cursor,
  projectId: projectIdSchema,
  ...geoWindowShape,
});

export const getGeoPromptFanoutsSchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("Tracked prompt ID from list_geo_prompts or list_geo_fanouts"),
  ...geoWindowShape,
});

export const listGeoPromptResultSummariesSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
  ...geoScanFilter,
  cursor: z
    .string()
    .regex(/^\d+$/)
    .optional()
    .describe("nextCursor from the previous list_geo_prompt_result_summaries response. Omit for the first page."),
  limit: z.number().int().min(1).max(100).default(20).describe("Number of prompt results per page"),
  engine: geoShortTextSchema
    .optional()
    .describe("Only results from this answer engine ID, as listed by list_geo_engines"),
  mentioned: z.boolean().optional().describe("true for answers that mention the brand, false for answers that do not"),
  query: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .optional()
    .describe("Only return results whose prompt text contains this phrase"),
});

export const getGeoPromptResultDetailSchema = z.object({
  projectId: projectIdSchema,
  checkId: geoResourceIdSchema.describe(
    "Check ID: a checkId from list_geo_prompt_result_summaries or a checks[].id from get_geo_prompt_history",
  ),
  includeRetrievedSources: z
    .boolean()
    .default(false)
    .describe("List every page the engine read but did not cite, not only the brand's own."),
});

const resultDetail = apiObjectOutputSchema("getGeoPromptResultDetail");
const detailRecord = resultDetail.shape.result;
if (!(detailRecord instanceof z.ZodObject)) throw new Error("Expected one prompt result");
export const geoPromptResultDetailOutputSchema = resultDetail.extend({
  result: detailRecord.extend({
    retrievedSourcesTotal: z
      .int()
      .nonnegative()
      .optional()
      .describe("Pages the engine read but did not cite, listed in retrievedSources or not"),
    retrievedSourcesNote: z.string().optional().describe("Set when pages were left out: how many and how to get them"),
  }),
});

export const getGeoCompetitorShareSchema = z.object({
  cursor: pageInput.cursor,
  projectId: projectIdSchema,
  ...geoWindowShape,
  brands: z
    .array(geoShortTextSchema)
    .min(1)
    .max(GEO_MAX_COMPETITORS)
    .optional()
    .describe("Only return these brands, matched case-insensitively"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(GEO_COMPETITOR_SHARE_MAX_LIMIT)
    .default(GEO_COMPETITOR_SHARE_DEFAULT_LIMIT)
    .describe("Maximum number of brands to return, ranked by mentions. The rest are summarized in otherBrands."),
  includeTrends: z
    .boolean()
    .default(false)
    .describe("Include per-brand daily trends and the daily timeseries for the returned brands"),
});

const geoBrandShareSchema = z.object({
  mentions: z.number().int(),
  share: z.number().describe("Fraction of all brand mentions in the window, 0 to 1"),
});

export const geoCompetitorShareOutputSchema = z.object({
  nextCursor: z.string().nullable(),
  configured: z.boolean(),
  totalBrands: z.number().int().describe("Number of brands mentioned in the window"),
  totalMentions: z.number().int().describe("Mentions across all brands in the window"),
  points: z.array(
    geoBrandShareSchema.extend({
      brand: z.string(),
      domain: z.string().nullable().describe("Website domain when available for this brand in the API’s top 50."),
      trend: z.array(z.object({ day: z.string(), value: z.number() })).optional(),
    }),
  ),
  otherBrands: geoBrandShareSchema.extend({
    count: z.number().int().describe("Brands not returned in points"),
  }),
  timeseries: apiResponsePropertySchema("getGeoVisibilityCompetitorShare", "timeseries").optional(),
  organization: apiResponsePropertySchema("getGeoVisibilityCompetitorShare", "organization"),
});

export const getGeoLanguageShareSchema = z
  .object({
    projectId: projectIdSchema,
    ...geoDailySeriesWindowShape,
  })
  .superRefine(checkDailySeriesWindow);

export const getGeoCompetitorDetailSchema = z.object({
  projectId: projectIdSchema,
  brand: geoShortTextSchema.describe("Competitor brand name as reported by get_geo_competitor_share"),
  ...geoWindowShape,
});
