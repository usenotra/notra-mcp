import * as z from "zod";
import { apiResponsePropertySchema } from "../utils/output-schema.js";
import { trafficClassificationSchema } from "./geo-traffic.js";
import { geoResourceIdSchema, geoWindowShape, projectIdSchema } from "./geo-fields.js";

export const getGeoSnapshotSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
});

export const getGeoChangesSchema = z.object({ projectId: projectIdSchema });

export const listGeoWhatsNextSchema = z.object({ projectId: projectIdSchema });

export const getGeoPromptHistorySchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("Tracked prompt ID from list_geo_prompts or a prompt result summary"),
  scanId: geoResourceIdSchema
    .optional()
    .describe("Limit the history to checks from this scan, from list_geo_scans. Omit to include every scan."),
});

export const getGeoSentimentSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
});

export const getGeoSentimentAnalysisSchema = getGeoSentimentSchema;

export const listGeoSentimentEvidenceSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
  cursor: z.string().min(1).max(4096).optional().describe("Cursor returned by the previous page"),
});

export const listGeoShelfSourcesSchema = z.object({
  projectId: projectIdSchema,
  offset: z
    .number()
    .int()
    .min(0)
    .max(100_000)
    .default(0)
    .describe("Sources to skip. Pass nextOffset from the previous page; omit for the first page."),
  limit: z.number().int().min(1).max(100).default(20).describe("Number of sources per page"),
});

const citedSourceClassSchema = z.enum([
  "owned",
  "competitor",
  "ugc",
  "reference",
  "regulator",
  "marketplace",
  "news",
  "blog_review",
]);

export const listCitedSourceScoresSchema = z.object({
  projectId: projectIdSchema,
  ...geoWindowShape,
  class: z
    .array(citedSourceClassSchema)
    .min(1)
    .optional()
    .describe(
      'Only return domains of these source classes. For pages you can pitch, pass ["blog_review", "news"]. Omit for every class.',
    ),
  opportunity: z
    .enum(["outreach_target", "community", "owned", "ignore"])
    .optional()
    .describe("Only return domains with this opportunity, for example outreach_target."),
  minScore: z.number().min(0).max(100).optional().describe("Only return domains scoring at least this much (0-100)."),
  sort: z
    .enum(["opportunity_score", "score", "citations", "engines", "prompts", "last_cited"])
    .optional()
    .describe(
      "Sort order, highest first. opportunity_score ranks what to work on first; score (the default) ranks how consistently answers cite a domain.",
    ),
  limit: z.number().int().min(1).max(200).optional().describe("Domains to return, up to 200. Defaults to 50."),
  urlLimit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Scored URLs per domain in topUrls, most cited first, up to 50. Defaults to 3."),
});

const readinessReportStatusSchema = apiResponsePropertySchema("getGeoAgentReadiness", "report", "status");

export const geoSnapshotOutputSchema = z.object({
  generatedAt: z.string().describe("ISO 8601 timestamp of when the snapshot was assembled"),
  window: z.object(geoWindowShape),
  visibility: z.object({
    configured: z.boolean(),
    checks: z.number(),
    mentions: z.number(),
    mentionRate: z.number(),
    citations: z.number(),
    visibility: z.number(),
    visibilityRate: z.number(),
    avgPosition: z.number().nullable(),
    engines: apiResponsePropertySchema("getGeoVisibilityOverview", "engines"),
  }),
  sentiment: apiResponsePropertySchema("getGeoSentiment", "summary").nullable(),
  changes: apiResponsePropertySchema("listGeoChanges", "summary").nullable(),
  competitors: z
    .object({
      tracked: z.number(),
      leaders: apiResponsePropertySchema("getGeoVisibilityCompetitorShare", "points"),
    })
    .nullable(),
  contentGaps: z
    .object({
      hasScanData: z.boolean(),
      promptGapCount: z.number(),
      searchGapCount: z.number(),
      topPromptGaps: apiResponsePropertySchema("listGeoContentGaps", "promptGaps"),
      topSearchGaps: apiResponsePropertySchema("listGeoContentGaps", "searchGaps"),
    })
    .nullable(),
  shelf: z
    .object({
      returnedSources: z.number(),
      hasMore: z.boolean(),
      topSources: apiResponsePropertySchema("listGeoShelfSources", "sources"),
    })
    .nullable(),
  agentReadiness: z
    .object({
      targetUrl: z.string(),
      status: z.union([readinessReportStatusSchema, z.literal("not_scanned")]),
      score: z.number().nullable(),
      scoreLabel: z.string().nullable(),
      topIssues: apiResponsePropertySchema("getGeoAgentReadiness", "report", "issues"),
    })
    .nullable(),
  traffic: z
    .object({
      configured: z.boolean(),
      classification: trafficClassificationSchema,
      totals: apiResponsePropertySchema("getGeoTrafficOverview", "totals"),
      topSources: apiResponsePropertySchema("getGeoTrafficOverview", "sources"),
    })
    .nullable(),
  recommendedNextActions: z.array(
    z.object({
      priority: z.enum(["high", "medium", "low"]),
      action: z.string(),
      reason: z.string(),
      tool: z.string().nullable().describe("Tool to call for this action, or null when it needs the Notra dashboard"),
      arguments: z.record(z.string(), z.unknown()).nullable().describe("Arguments to pass to tool"),
      usesCredits: z.boolean().describe("Calling tool books AI credits; confirm with the user first"),
    }),
  ),
  warnings: z.array(z.object({ section: z.string(), message: z.string() })),
  organization: apiResponsePropertySchema("getGeoVisibilityOverview", "organization"),
});
