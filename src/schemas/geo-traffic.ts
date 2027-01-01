import * as z from "zod";
import { GEO_TRAFFIC_CATEGORY_VALUES, GEO_TRAFFIC_VISITOR_TYPE_VALUES } from "../constants/geo.js";
import {
  GEO_ANALYTICS_PATH_MAX_LENGTH,
  GEO_INGEST_FRAMEWORK_VALUES,
  GEO_TRAFFIC_SITES_VALUES,
} from "../constants/geo.js";
import { geoResourceIdSchema, geoShortTextSchema, geoWindowShape, projectIdSchema } from "./geo-fields.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";
import { pageInput, pageOutput, pagedOutput } from "./pagination.js";

export const trafficClassificationSchema = z.object({
  totalRequests: z.number().int(),
  unknownRequests: z.number().int(),
  classifiedShare: z
    .number()
    .min(0)
    .max(1)
    .nullable()
    .describe(
      "Fraction of captured requests classified as crawler, AI referral or human in this window. Null with no requests.",
    ),
});

export const geoTrafficOverviewOutputSchema = apiObjectOutputSchema("getGeoTrafficOverview").extend({
  ...pageOutput,
  sourcePoints: apiResponsePropertySchema("getGeoTrafficOverview", "points").optional(),
  classification: trafficClassificationSchema,
});

export const geoMcpAnalyticsOutputSchema = apiObjectOutputSchema("getGeoMcpAnalytics").extend({
  ...pageOutput,
  reportingStatus: z.enum(["not_configured", "no_requests_in_window", "reporting"]),
});

const geoTrafficWindowShape = {
  ...geoWindowShape,
  days: geoWindowShape.days.describe("Rolling days through today (default 30). Ignored with from."),
};

const geoMcpWindowShape = {
  ...geoWindowShape,
  days: geoWindowShape.days.describe("Rolling days through today (default 14). Ignored with from."),
};

const geoTrafficHostShape = {
  host: geoShortTextSchema
    .optional()
    .describe("Only count this hostname, such as www.example.com. Subdomains are included. Omit for every host."),
};

/** The host, page and Notra Sites filters the dashboard's Analytics tab offers. */
const geoTrafficFilterShape = {
  ...geoTrafficHostShape,
  path: z
    .string()
    .trim()
    .startsWith("/")
    .max(GEO_ANALYTICS_PATH_MAX_LENGTH)
    .optional()
    .describe("Only count this exact page path, such as /pricing. Omit for every page."),
  sites: z
    .enum(GEO_TRAFFIC_SITES_VALUES)
    .optional()
    .describe("Leaves out traffic to sites hosted on Notra Sites. Omit to include that traffic."),
};

export const getGeoTrafficOverviewSchema = z.strictObject({
  ...pageInput,
  detail: z
    .enum(["summary", "full"])
    .default("summary")
    .describe(
      "Summary groups daily visits by visitor type. Full pages through source-level daily points as well as sources.",
    ),
  projectId: projectIdSchema,
  ...geoTrafficWindowShape,
  ...geoTrafficFilterShape,
});

export const getGeoTrafficLogSchema = z.strictObject({
  projectId: projectIdSchema,
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .optional()
    .describe("Number of most recent events to return. Defaults to 50."),
  visitorTypes: z
    .array(z.enum(GEO_TRAFFIC_VISITOR_TYPE_VALUES))
    .max(3)
    .optional()
    .describe(
      "Visitor types to include: crawler for AI bots fetching pages, ai_referral for people who clicked through from an AI answer. Omit for both.",
    ),
  categories: z
    .array(z.enum(GEO_TRAFFIC_CATEGORY_VALUES))
    .max(3)
    .optional()
    .describe(
      "Crawler categories to include: training-crawler collects model training data, search-index builds an AI search index, assistant-browse fetches pages live while answering. Omit for all.",
    ),
  ...geoTrafficHostShape,
});

export const listGeoTrafficJourneysSchema = z.strictObject({
  projectId: projectIdSchema,
  cursor: pageInput.cursor,
  limit: z.int().min(1).max(100).default(5).describe("Maximum journeys per page, most recent first. Defaults to 5."),
  detail: z
    .enum(["summary", "full"])
    .default("full")
    .describe("Summary includes up to 5 unordered samplePaths per journey. Full includes all sampled paths."),
  ...geoTrafficWindowShape,
});

export const getGeoTrafficJourneySchema = z.strictObject({
  cursor: pageInput.cursor,
  limit: z.int().min(1).max(200).default(200).describe("Maximum events per page. Defaults to 200."),
  projectId: projectIdSchema,
  journeyId: z
    .string()
    .min(1)
    .max(128)
    .describe("journeyId from list_geo_traffic_journeys or from a get_geo_traffic_log event"),
  ...geoTrafficWindowShape,
});

export const listGeoTrafficPagesSchema = z.strictObject({
  projectId: projectIdSchema,
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .optional()
    .describe("Number of top pages to return, ranked by visits. Defaults to 20."),
  visitorType: z
    .enum(GEO_TRAFFIC_VISITOR_TYPE_VALUES)
    .optional()
    .describe(
      "Only count crawler (AI bots fetching pages) or ai_referral (people who clicked through from an AI answer) visits. Omit for both.",
    ),
  ...geoTrafficHostShape,
  ...geoTrafficWindowShape,
});

const optionalTrackingProjectId = (purpose: string) =>
  projectIdSchema.optional().describe(`${purpose}, from list_projects. Omit for the organization's oldest project.`);

export const getGeoIngestSetupSchema = z.strictObject({
  projectId: optionalTrackingProjectId("Project whose notra.js web key and prompts to return"),
  framework: z
    .enum(GEO_INGEST_FRAMEWORK_VALUES)
    .optional()
    .describe(
      "Framework the site's server runs on. Returns only that framework's server snippet, agent prompt and guide. Omit for every framework.",
    ),
});

export const getGeoTrackingStatusSchema = z.strictObject({
  projectId: optionalTrackingProjectId("Project to check"),
});

export const addGeoTrackedDomainSchema = z.strictObject({
  projectId: projectIdSchema,
  host: geoShortTextSchema.describe(
    "Domain to track, such as a host from rejectedHosts in get_geo_tracking_status. Subdomains are included.",
  ),
});

export const requestGeoTrackingTokenSchema = z.strictObject({
  projectId: projectIdSchema.describe("Project whose tracking token the user should copy, from list_projects."),
  envFile: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .refine((file) => !/^(?:[\\/]|[A-Za-z]:)/.test(file) && !file.split(/[\\/]/).includes(".."), {
      message: "Use a path inside the repository, without a leading slash or ..",
    })
    .optional()
    .describe(
      "Env file the code reads the token from, relative to the repository root, such as .env.local. Defaults to .env.",
    ),
});

export const geoTrackingTokenOutputSchema = z.object({
  status: z
    .enum(["opened", "declined", "manual"])
    .describe(
      "opened: the user accepted the link to the Tracking settings. declined: they declined or dismissed it. manual: the client can't open links, so give the user url and command yourself.",
    ),
  url: z.string().describe("The project's Tracking settings in the Notra dashboard, where the token is shown."),
  command: z
    .string()
    .describe(
      "notra CLI command that writes the token to envFile without printing it. It needs a notra login (notra auth login) or NOTRA_API_KEY with write access. Run it from the repository root, or give it to the user.",
    ),
  envName: z.string().describe("Environment variable the tracking code reads the token from."),
  envFile: z.string(),
  message: z.string().describe("Instructions to show the user."),
});

/** The setup response for one framework, with the other frameworks' entries left out. */
export const geoIngestSetupOutputSchema = (() => {
  const full = apiObjectOutputSchema("getGeoIngestSetup");
  const shape = full.shape;
  const agentPrompts = shape.agentPrompts as z.ZodObject;
  const docs = shape.docs as z.ZodObject;
  return full.extend({
    snippets: (shape.snippets as z.ZodObject).partial(),
    agentPrompts: agentPrompts
      .extend({ server: (agentPrompts.shape.server as z.ZodObject).partial() })
      .describe(
        "Ready-to-run coding-agent instructions, one per install method. Each names the token's environment variable. Where one says to ask the user for the token's value, call request_geo_tracking_token instead, so the token never passes through the chat.",
      ),
    docs: docs.extend({ frameworks: (docs.shape.frameworks as z.ZodObject).partial() }),
  });
})();

export const getGeoWebAnalyticsSchema = z.strictObject({
  projectId: projectIdSchema,
  ...geoTrafficWindowShape,
  ...geoTrafficFilterShape,
});

export const getGeoWebAnalyticsBreakdownsSchema = z.strictObject({
  projectId: projectIdSchema,
  utmDimension: z
    .enum(["source", "medium", "campaign", "term", "content"])
    .optional()
    .describe("UTM parameter to break sessions down by. Omit for the page, source, country and other breakdowns."),
  ...geoTrafficWindowShape,
  ...geoTrafficFilterShape,
});

export const getGeoTrafficJourneyStatsSchema = z.strictObject({
  ...pageInput,
  detail: z
    .enum(["summary", "full"])
    .default("summary")
    .describe(
      "Summary returns top pages and totals by visitor type. Full adds page-level daily counts and individual sources.",
    ),
  projectId: projectIdSchema,
  ...geoTrafficWindowShape,
});

const stats = pagedOutput("getGeoTrafficJourneyStats");
const pages = stats.shape.pages;
if (!(pages instanceof z.ZodArray && pages.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of traffic pages");
}
export const geoJourneyStatsOutputSchema = stats.extend({
  pages: z.array(pages.element.partial({ daily: true })),
  sourceDetails: apiResponsePropertySchema("getGeoTrafficJourneyStats", "sources").optional(),
});

export const geoProjectOnlySchema = z.strictObject({ projectId: projectIdSchema });

export const getGeoMcpAnalyticsSchema = z.strictObject({
  ...pageInput,
  projectId: projectIdSchema,
  ...geoMcpWindowShape,
});

export const getGeoMcpToolAnalyticsSchema = z.strictObject({
  projectId: projectIdSchema,
  toolName: geoShortTextSchema.describe("Tool name as your MCP server registers it (see get_geo_mcp_analytics)"),
  ...geoMcpWindowShape,
});
