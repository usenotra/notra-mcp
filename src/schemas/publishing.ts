import * as z from "zod";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";
import { idempotencyKeySchema } from "./api.js";
import { listPageInput } from "./pagination.js";

const REVISION_MAX = 2_147_483_647;

const idSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .refine((value) => value !== "." && value !== "..", "Use an ID, not a dot segment");
const siteId = idSchema.describe("Site ID from list_sites.");
const postId = idSchema.describe("Post ID from list_posts.");
const deploymentId = idSchema.describe("Deployment ID from list_site_deployments.");
const domainId = idSchema.startsWith("dom_").describe("Domain ID from get_site or add_site_domain.");
const versionId = z.uuid().describe("Version ID from list_post_versions.");
const revision = z.number().int().min(0).max(REVISION_MAX);
const write = { idempotencyKey: idempotencyKeySchema };
const chunkCursor = z
  .string()
  .regex(/^[a-f0-9]{64}:[1-9]\d{0,8}$/)
  .optional()
  .describe("Pass nextCursor from the previous chunk until it is null. Concatenate chunks in order.");

const siteShape = { siteId };
const postShape = { postId };
const domainShape = { siteId, domainId };

export const hostedPostSchema = z.strictObject({
  siteId,
  postId,
  revision: revision.describe("currentRevision from list_post_versions. A changed post is refused."),
  hidden: z.boolean().describe("metadata.hidden from get_post. Hidden pages are still public by URL."),
  ...write,
});

export const addSiteDomainSchema = z.strictObject({
  ...siteShape,
  kind: z.enum(["subdomain", "proxy"]).describe("How the address reaches the Site."),
  value: z.string().trim().min(3).max(253).describe("The hostname to serve the Site on."),
  ...write,
});

export const siteDomainActionSchema = z.strictObject({ ...domainShape, ...write });

export const rollbackSiteDeploymentSchema = z.strictObject({ siteId, deploymentId, ...write });

export const promoteSiteDeploymentSchema = z.strictObject({ ...siteShape, ...write });

export const listSiteDesignVersionsSchema = z.strictObject({ ...siteShape, ...listPageInput });

export const restoreSiteDesignVersionSchema = z.strictObject({
  siteId,
  versionId: idSchema
    .startsWith("dsgn_")
    .describe("Design version ID from list_site_design_versions, not a deployment ID."),
  ...write,
});

export const getPostPullRequestSchema = z.strictObject({
  ...postShape,
  cursor: chunkCursor,
});

export const mergePostPullRequestSchema = z.strictObject({
  ...postShape,
  pullRequestNumber: z.number().int().positive().describe("pullRequestNumber from get_post_pull_request."),
  headSha: z.string().min(1).max(64).describe("headSha from the reviewed get_post_pull_request result."),
  commentsKey: z
    .string()
    .max(64)
    .nullable()
    .optional()
    .describe("commentsKey from the review. New comments require another review."),
  acceptNoChecks: z
    .boolean()
    .optional()
    .describe("Merge although no checks ran, only after the user agreed. Never overrides failed checks."),
  startChecks: z.boolean().optional().describe("Only mark a draft pull request ready so checks start. Does not merge."),
  ...write,
});

export const publishPostNowSchema = z.strictObject({ ...postShape, ...write });

export const retryPostScheduleSchema = z.strictObject({
  scheduledPublicationId: idSchema.describe("ID of the failed destination from get_post_schedule, not the post ID."),
  repeatOf: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe("Earlier social send ID. Only after checking for a duplicate and the user permitted a repeat."),
  ...write,
});

export const listPostVersionsSchema = z.strictObject({
  ...postShape,
  cursor: revision.optional().describe("nextCursor from the previous page."),
  limit: z.number().int().min(1).max(50).optional().describe("Versions per page. Defaults to 20."),
});

export const getPostVersionSchema = z.strictObject({ ...postShape, versionId, cursor: chunkCursor });

export const restorePostVersionSchema = z.strictObject({
  ...postShape,
  versionId,
  expectedRevision: revision.describe(
    "currentRevision from list_post_versions. The restore fails if the post changed.",
  ),
  ...write,
});

const chunk = z.object({ chunk: z.string(), nextCursor: z.string().nullable() });

export const postVersionOutput = apiObjectOutputSchema("getPostVersion").extend({
  version: z.union([apiResponsePropertySchema("getPostVersion", "version"), chunk]),
});

export const pullRequestChunkOutput = chunk.extend({
  organization: apiResponsePropertySchema("getPostPullRequest", "organization"),
});
