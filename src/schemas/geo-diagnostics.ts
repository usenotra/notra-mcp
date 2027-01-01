import * as z from "zod";
import { listPageInput, pageInput, pagedOutput } from "./pagination.js";
import { visibilityEnginesSchema } from "./geo-visibility.js";
import {
  GEO_CITED_PLATFORMS,
  GEO_CITED_SOURCE_DEFAULT_URLS,
  GEO_CLAIM_AGENT_MAX_LENGTH,
  GEO_SENTIMENT_LABELS,
} from "../constants/geo.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";
import { trafficClassificationSchema } from "./geo-traffic.js";
import { geoResourceIdSchema, geoWindowShape, projectIdSchema } from "./geo-fields.js";

export const getGeoSnapshotSchema = z.object({
  projectId: projectIdSchema,
  limit: z.int().min(1).max(5).default(2).describe("Top items per diagnostic section, 1–5. Defaults to 2."),
  ...geoWindowShape,
});

export const getGeoChangesSchema = z.object({ projectId: projectIdSchema });

export const listGeoWhatsNextSchema = z.object({
  projectId: projectIdSchema,
  view: z
    .literal("work")
    .optional()
    .describe(
      "Include steps, actor, target and verification, plus authorized Shelf Space and outreach reviews. Omit for the original list.",
    ),
  ...listPageInput,
});

const whatsNextKeySchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .describe("The item's key, exactly as list_geo_whats_next returns it, for example gap:prompt:<id>");

export const getGeoWhatsNextItemSchema = z.object({ projectId: projectIdSchema, key: whatsNextKeySchema });

export const updateGeoWhatsNextItemSchema = z
  .object({
    projectId: projectIdSchema,
    key: whatsNextKeySchema,
    action: z
      .enum(["done", "dismiss", "reopen"])
      .describe(
        "done: the change is live. dismiss: nobody should do it; hides it for the whole workspace. reopen: undo either one.",
      ),
    url: z
      .url({ protocol: /^https?$/ })
      .optional()
      .describe("For done: the page you changed, on the project's own domain. Stored for content gaps only."),
    recheck: z
      .boolean()
      .optional()
      .describe(
        "For done: whether Notra checks the change. Required for content gaps, where true needs url and can use the plan's AI answers, so ask the user first; false only marks it done. For a readiness check, true starts a free scan. Autopilot to-dos are rechecked either way.",
      ),
    agent: z
      .string()
      .trim()
      .min(1)
      .max(GEO_CLAIM_AGENT_MAX_LENGTH)
      .optional()
      .describe('For done: name of your agent, for example "Claude Code". Saved for Autopilot to-dos only.'),
  })
  .refine(
    ({ action, url, recheck, agent }) =>
      action === "done" || (url === undefined && recheck === undefined && agent === undefined),
    { message: "url, recheck and agent only go with action done" },
  );

export const getGeoPromptHistorySchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("Tracked prompt ID from list_geo_prompts or a prompt result summary"),
  scanId: geoResourceIdSchema
    .optional()
    .describe("Limit the history to checks from this scan, from list_geo_scans. Omit to include every scan."),
});

const sentimentWindow = z.object({
  projectId: projectIdSchema,
  days: geoWindowShape.days.describe("Days ending on to (default 30). Ignored when from is set."),
  from: geoWindowShape.from.describe("First UTC day, inclusive. A fixed range can span up to 366 days."),
  to: geoWindowShape.to.describe("Last UTC day, inclusive. Defaults to today, including when using days."),
});

export const getGeoSentimentSchema = sentimentWindow.extend({
  includeDaily: z
    .boolean()
    .optional()
    .describe(
      "Include daily points for both periods in the text reply. Defaults to summaries and engine splits. Structured data and the chart always include the daily series.",
    ),
});

export const getGeoSentimentAnalysisSchema = sentimentWindow;

export const listGeoSentimentEvidenceSchema = sentimentWindow.extend({
  sentiment: z
    .enum([...GEO_SENTIMENT_LABELS, "all"])
    .optional()
    .describe(
      "Defaults to negative. Use all for every classified mention. Keep the same filter and window across pages.",
    ),
  cursor: z.string().min(1).max(4096).optional().describe("Cursor returned by the previous page"),
});

const evidencePage = apiObjectOutputSchema("listGeoSentimentEvidence");
const evidenceItems = evidencePage.shape.items;
if (!(evidenceItems instanceof z.ZodArray && evidenceItems.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of sentiment evidence objects");
}
export const geoSentimentEvidenceOutputSchema = evidencePage.extend({
  items: z
    .array(evidenceItems.element.extend({ sentiment: z.enum(GEO_SENTIMENT_LABELS) }))
    .describe("Newest first, 25 per page. Only the first brand mention in each conversation counts."),
  nextCursor: z.string().nullable().describe("Reuse as cursor with the same window and sentiment, or null at the end."),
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
  limit: z.number().int().min(1).max(100).default(10).describe("Sources per page. Defaults to 10."),
  detail: z
    .enum(["full", "compact"])
    .default("full")
    .describe(
      "compact: about a third the size, with competitors that are not on a page only named in absentCompetitors. full: a placements row for each of them.",
    ),
});

const shelfSources = apiObjectOutputSchema("listGeoShelfSources");
const shelfRows = shelfSources.shape.sources;
if (!(shelfRows instanceof z.ZodArray && shelfRows.element instanceof z.ZodObject)) {
  throw new Error("Expected a list of shelf sources");
}
export const listGeoShelfSourcesOutputSchema = shelfSources.extend({
  sources: z.array(
    shelfRows.element.extend({
      absentCompetitors: z
        .array(z.string())
        .optional()
        .describe("With detail compact: tracked competitors the page does not list."),
    }),
  ),
});

const shelfEntryIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .describe("Shelf entry ID: the id of an entry from list_geo_shelf");

export const listGeoShelfSchema = z.object({
  projectId: projectIdSchema,
  view: z
    .enum(["list", "next"])
    .default("list")
    .describe(
      "list (default): filtered and sorted pages. next: the few pages worth the most work now; ignores the filters.",
    ),
  filter: z
    .enum(["next_steps", "relevant", "opportunities", "on_shelf", "unknown", "all"])
    .default("next_steps")
    .describe(
      "next_steps (default): pages with work to do and open tickets. relevant: cited twice in 30 days, ticketed or added by hand. opportunities: competitors on the page, you not. on_shelf: you are on it. unknown: not checked yet. all: everything.",
    ),
  ticket: z
    .enum(["any", "open", "in_progress", "closed", "unassigned", "mine"])
    .default("any")
    .describe(
      "Filter by ticket: open, in_progress, closed (won, lost or dismissed), unassigned (open with nobody assigned) or mine (open and assigned to you). any applies no ticket filter.",
    ),
  search: z
    .string()
    .max(200)
    .default("")
    .describe("Match title, domain, URL, ticket notes, brands on the page or assignee names."),
  sort: z
    .enum(["priority", "citations", "title", "own", "ticket"])
    .default("priority")
    .describe("priority (default): what the next step is worth, highest first. citations: AI answers in 30 days."),
  offset: z.number().int().min(0).max(100_000).default(0).describe("Pass nextOffset from the previous page."),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe("Entries per page, about 1.3 KB each. Defaults to 10, or 5 for next."),
});

export const getGeoShelfEntrySchema = z.object({ projectId: projectIdSchema, entryId: shelfEntryIdSchema });

export const updateGeoShelfEntrySchema = z.object({
  projectId: projectIdSchema,
  entryId: shelfEntryIdSchema,
  status: z
    .enum(["open", "in_progress", "won", "lost", "dismissed"])
    .optional()
    .describe(
      "Ticket status; opens a ticket when there is none. won: you got listed. lost: the editor said no. dismissed: nobody should work on this page.",
    ),
  assigneeMemberId: z
    .string()
    .min(1)
    .nullable()
    .optional()
    .describe("Organization member ID to assign, me for yourself (OAuth or account key only), or null to unassign."),
  dueAt: z.iso
    .datetime({ offset: true })
    .nullable()
    .optional()
    .describe("Due date as ISO 8601, with Z or an offset, or null to clear it."),
  priority: z
    .enum(["low", "medium", "high"])
    .nullable()
    .optional()
    .describe(
      "Ticket priority the team sets, or null to clear it. Opens a ticket when there is none. Separate from nextStep.priority, the score Notra computes for each entry.",
    ),
  notes: z
    .string()
    .max(2000)
    .nullable()
    .optional()
    .describe(
      "Free-text ticket notes, or null to clear them. Replaces the existing notes. Opens a ticket when there is none.",
    ),
  onPage: z
    .array(
      z.object({
        competitorId: z.string().min(1).nullable().describe("Tracked competitor ID, or null for your own brand"),
        status: z
          .enum(["present", "absent", "unknown"])
          .describe(
            "present: the brand is on the page. absent: it is not. unknown: not checked. Sending unknown for a competitor removes its recorded placement.",
          ),
      }),
    )
    .max(50)
    .optional()
    .describe("What you saw on the page, after check_page: whether your brand and each competitor is on it."),
});

export const createGeoShelfEntrySchema = z.object({
  projectId: projectIdSchema,
  url: z.url().max(2048).describe("Public page to track"),
  title: z
    .string()
    .trim()
    .max(200)
    .nullable()
    .optional()
    .describe("Page title. Left out or null, Notra fills in the title it reads from the page."),
  kind: z
    .enum(["listicle", "review_site", "community", "news", "docs", "video", "other"])
    .optional()
    .describe("Type of page; guessed from the domain when left out."),
  openTicket: z.boolean().default(false).describe("Open a ticket assigned to you at once."),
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
  ...pageInput,
  urlLimit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .default(GEO_CITED_SOURCE_DEFAULT_URLS)
    .describe(
      "Scored URLs per domain in topUrls, most cited first, up to 50. Defaults to 1; urlCount says how many the domain has.",
    ),
});

export const citedSourceScoresOutputSchema = pagedOutput("listCitedSourceScores").extend({
  topUrlsNote: z.string().optional().describe("Set when a domain has more scored URLs than topUrls shows"),
});

export const listCitedPlatformsSchema = z.object({
  cursor: pageInput.cursor,
  projectId: projectIdSchema,
  ...geoWindowShape,
  platform: z
    .array(z.enum(GEO_CITED_PLATFORMS))
    .min(1)
    .optional()
    .describe('Only these platforms, for example ["reddit", "youtube"]. Omit for all of them.'),
  group: z
    .string()
    .min(1)
    .max(500)
    .optional()
    .describe(
      "Only pages in this group, using a group's key from a previous call, such as a subreddit or YouTube channel. Groups and platform totals are unaffected.",
    ),
  limit: z
    .int()
    .min(1)
    .max(200)
    .default(10)
    .describe("Pages and groups per platform, most cited first, up to 200. Defaults to 10."),
});

const readinessReportStatusSchema = apiResponsePropertySchema("getGeoAgentReadiness", "report", "status");

const geoDiagnosticPointerSchema = z.object({
  reason: z.string(),
  tool: z.string().nullable().describe("Tool to call, or null when it needs the Notra dashboard"),
  arguments: z.record(z.string(), z.unknown()).nullable().describe("Arguments to pass to tool"),
});

export const geoSnapshotOutputSchema = z.object({
  generatedAt: z.string().describe("ISO 8601 timestamp of when the snapshot was assembled"),
  countingNote: z.string(),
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
    engines: visibilityEnginesSchema,
  }),
  sentiment: apiResponsePropertySchema("getGeoSentiment", "summary").nullable(),
  changes: apiResponsePropertySchema("listGeoChanges", "summary").nullable(),
  competitors: z
    .object({
      tracked: z.number().describe("Distinct brands mentioned, including your own and untracked brands"),
      leaders: apiResponsePropertySchema("getGeoVisibilityCompetitorShare", "points"),
    })
    .nullable(),
  contentGaps: z
    .object({
      hasScanData: z.boolean(),
      snapshotReady: apiResponsePropertySchema("listGeoContentGaps", "snapshotReady"),
      aiSearchGapCount: z.number(),
      topAiSearchGaps: z.array(z.object({ id: z.string(), query: z.string(), opportunity: z.number() })),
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
      topSources: listGeoShelfSourcesOutputSchema.shape.sources,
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
    geoDiagnosticPointerSchema.extend({
      priority: z.enum(["high", "medium", "low"]),
      action: z.string(),
      usesCredits: z.boolean().describe("Calling tool books AI credits; confirm with the user first"),
    }),
  ),
  diagnosticHints: z.array(geoDiagnosticPointerSchema).describe("Unranked diagnostic pointers outside the task list"),
  warnings: z.array(z.object({ section: z.string(), message: z.string() })),
  organization: apiResponsePropertySchema("getGeoVisibilityOverview", "organization"),
});
