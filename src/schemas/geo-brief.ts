import * as z from "zod";
import { listPageInput, pageInput } from "./pagination.js";
import {
  GEO_BRIEF_SOURCE_KIND_VALUES,
  GEO_CLAIM_AGENT_MAX_LENGTH,
  GEO_CLAIM_DEFAULT_TTL_MINUTES,
  GEO_CLAIM_MAX_TTL_MINUTES,
  GEO_CLAIM_REASON_MAX_LENGTH,
  GEO_CLAIM_SOURCE_KIND_VALUES,
  GEO_CONTENT_SUBTYPE_VALUES,
  GEO_MAX_COMPETITORS,
} from "../constants/geo.js";
import { geoResourceIdSchema, projectIdSchema } from "./geo-fields.js";

export const listGeoContentGapsSchema = z.object({
  ...pageInput,
  limit: pageInput.limit.default(5).describe("Rows per gap type. Defaults to 5."),
  projectId: projectIdSchema,
});

export const updateGeoContentGapSchema = z.object({
  projectId: projectIdSchema,
  promptId: geoResourceIdSchema.describe("The id of a promptGaps row from list_geo_content_gaps"),
  ignored: z.boolean().describe("true hides the gap from content gaps and brief planning; false brings it back"),
});

export const listGeoContentBriefsSchema = z.object({
  projectId: projectIdSchema,
  ...listPageInput,
});

export const planGeoContentBriefSchema = z.object({
  projectId: projectIdSchema,
  topic: z
    .string()
    .trim()
    .min(3)
    .max(200)
    .describe(
      "What the article should target, such as a buyer question or subject. Replaced by the source prompt when sourceKind is gap, prompt or search_console.",
    ),
  autoApprove: z.boolean().optional().describe("Approve the brief immediately and start the writer (default false)"),
  contentSubtype: z
    .enum(GEO_CONTENT_SUBTYPE_VALUES)
    .optional()
    .describe("Article format to plan, such as a comparison or how-to. Omit to let the planner choose."),
  brandVoiceIds: z
    .array(geoResourceIdSchema)
    .max(8)
    .optional()
    .describe(
      "Brand identity IDs from list_brand_identities whose voice the article uses. Only the first is used; it overrides the project's linked brand identity.",
    ),
  competitorIds: z
    .array(geoResourceIdSchema)
    .max(GEO_MAX_COMPETITORS)
    .optional()
    .describe("IDs of tracked competitors from list_geo_competitors that the article should position against"),
  sitemapId: geoResourceIdSchema
    .optional()
    .describe(
      "ID of one of the brand identity's sitemaps, set up in the Notra dashboard, to pick internal links from. Omit to use all of its sitemaps.",
    ),
  sourceKind: z
    .enum(GEO_BRIEF_SOURCE_KIND_VALUES)
    .optional()
    .describe(
      "Where the topic comes from: manual uses topic as given; gap, prompt and search_console use the row named by sourceId. Omit for manual.",
    ),
  sourceId: z
    .string()
    .min(1)
    .optional()
    .describe(
      "Source row for sourceKind: a tracked prompt ID (a promptGaps row or list_geo_prompts) for gap or prompt, or a prompt suggestion ID (a searchGaps row or list_geo_prompt_suggestions) for search_console. An open brief for the same source is reused.",
    ),
  existingPageUrl: z
    .url()
    .max(2048)
    .optional()
    .describe(
      "An existing page the article should refresh instead of creating a competing page, such as a target from a gap's recommendation. Omit to plan a new page.",
    ),
});

export const getGeoContentBriefSchema = z.object({
  projectId: projectIdSchema,
  briefId: geoResourceIdSchema.describe(
    "ID of the brief, from list_geo_content_briefs, plan_geo_content_brief or brief.briefId on a list_geo_content_gaps row",
  ),
});

const briefLineSchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\r\n]*$/, "Must be a single line");

export const updateGeoContentBriefSchema = z
  .object({
    projectId: projectIdSchema,
    briefId: geoResourceIdSchema.describe(
      "ID of a draft or failed brief, from list_geo_content_briefs, plan_geo_content_brief or brief.briefId on a list_geo_content_gaps row",
    ),
    expectedUpdatedAt: z.iso
      .datetime()
      .optional()
      .describe(
        "The brief's updatedAt from your last read. Fails if the brief changed since; omit to overwrite the latest version",
      ),
    workingTitle: briefLineSchema.max(120).optional().describe("Working title, also used as the post title"),
    targetPrompt: briefLineSchema.optional().describe("The question a buyer would ask an AI assistant"),
    intent: briefLineSchema.optional().describe("Search intent behind the target prompt"),
    audience: briefLineSchema.optional().describe("Who the article is for, one line"),
    jobToBeDone: briefLineSchema.optional().describe("What the reader is trying to get done, one line"),
    sections: z
      .array(
        z.object({
          heading: briefLineSchema.describe("H2 heading for the section"),
          goal: briefLineSchema.describe("One sentence on what the reader should take away"),
          claims: z.array(briefLineSchema).max(5).describe("Concrete, checkable claims the section must make"),
        }),
      )
      .min(3)
      .max(8)
      .optional()
      .describe("The full outline in order (3-8 sections). Replaces every existing section"),
    questionsToAnswer: z.array(briefLineSchema).max(8).optional().describe("FAQ questions. Replaces the whole list"),
    internalLinks: z
      .array(
        z.object({
          url: briefLineSchema.describe("URL of the page on your site to link to"),
          anchor: briefLineSchema.describe("Link text to use in the article"),
          why: briefLineSchema.describe("One line on why the reader benefits from this link"),
        }),
      )
      .max(6)
      .optional()
      .describe("Internal links to include. Replaces the whole list"),
    acceptanceChecklist: z
      .array(briefLineSchema)
      .max(8)
      .optional()
      .describe(
        "Checks the finished article must pass before it counts as done, one per entry. Replaces the whole list.",
      ),
  })
  .refine(
    ({ projectId: _projectId, briefId: _briefId, expectedUpdatedAt: _expected, ...fields }) =>
      Object.values(fields).some((value) => value !== undefined),
    { message: "Provide at least one field to update" },
  );

export const approveGeoContentBriefSchema = z.object({
  projectId: projectIdSchema,
  briefId: geoResourceIdSchema.describe(
    "ID of a draft or failed brief, from plan_geo_content_brief or list_geo_content_briefs",
  ),
});

const geoClaimTargetShape = {
  projectId: projectIdSchema,
  briefId: geoResourceIdSchema
    .optional()
    .describe(
      "ID of the brief to claim. A brief planned from a gap shares that gap's claim. Send this or sourceKind with sourceId.",
    ),
  sourceKind: z
    .enum(GEO_CLAIM_SOURCE_KIND_VALUES)
    .optional()
    .describe(
      "Kind of gap: gap for a promptGaps row, search_console for a searchGaps row, ai_search for an aiSearchGaps row, prompt for a tracked prompt. gap and prompt share one claim.",
    ),
  sourceId: z.string().min(1).optional().describe("The gap's id from list_geo_content_gaps. Send with sourceKind."),
};

function hasOneClaimTarget(value: { briefId?: string; sourceKind?: string; sourceId?: string }) {
  return value.briefId ? !(value.sourceKind || value.sourceId) : Boolean(value.sourceKind && value.sourceId);
}

const claimTargetMessage = "Send either briefId, or sourceKind with sourceId";

export const claimGeoContentSchema = z
  .object({
    ...geoClaimTargetShape,
    agent: z
      .string()
      .trim()
      .min(1)
      .max(GEO_CLAIM_AGENT_MAX_LENGTH)
      .describe('Name of your agent, shown in Notra while the claim is held, for example "Claude Code"'),
    ttlMinutes: z
      .number()
      .int()
      .min(1)
      .max(GEO_CLAIM_MAX_TTL_MINUTES)
      .optional()
      .describe(`Minutes until the claim lapses unless renewed. Defaults to ${GEO_CLAIM_DEFAULT_TTL_MINUTES}.`),
  })
  .refine(hasOneClaimTarget, { message: claimTargetMessage });

export const releaseGeoContentClaimSchema = z
  .object(geoClaimTargetShape)
  .refine(hasOneClaimTarget, { message: claimTargetMessage });

export const reportGeoContentAgentFailureSchema = z
  .object({
    ...geoClaimTargetShape,
    reason: z
      .string()
      .trim()
      .min(1)
      .max(GEO_CLAIM_REASON_MAX_LENGTH)
      .describe("Why your agent could not finish. Saved as the error on the gap's open brief, if it has one."),
  })
  .refine(hasOneClaimTarget, { message: claimTargetMessage });
