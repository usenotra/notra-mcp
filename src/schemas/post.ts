import * as z from "zod";
import {
  CONTENT_TYPE_VALUES,
  CREATABLE_CONTENT_TYPE_VALUES,
  GENERATABLE_CONTENT_TYPE_VALUES,
  POST_IMAGE_BASE64_MAX_LENGTH,
  POST_IMAGE_URL_MAX_LENGTH,
  POST_MARKDOWN_MAX_LENGTH,
  POST_SLUG_MAX_LENGTH,
  POST_SLUG_PATTERN,
  POST_STATUS_VALUES,
  POST_TITLE_MAX_LENGTH,
} from "../constants/post.js";
import { apiObjectOutputSchema, apiResponsePropertySchema } from "../utils/output-schema.js";
import { idempotencyKeySchema } from "./api.js";
import { geoWindowShape, projectIdSchema } from "./geo-fields.js";
import { recordCursor } from "./pagination.js";
import { brandIdentityIdFilterSchema, contentTypeFilterSchema, statusFilterSchema } from "./post-filters.js";

export const listPostsSchema = z.strictObject({
  projectId: projectIdSchema.optional().describe("Only posts in this project from list_projects."),
  sort: z.enum(["asc", "desc"]).optional().describe("Order of posts by creation date. Omit to list the newest first."),
  limit: z.number().int().min(1).max(100).optional().describe("Number of posts per page. Defaults to 10."),
  page: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("Which page of results to return, starting at 1. Use pagination in the response to find further pages."),
  status: statusFilterSchema,
  contentType: contentTypeFilterSchema,
  brandIdentityId: brandIdentityIdFilterSchema,
});

export const postSummaryListOutputSchema = z.object({
  organization: apiResponsePropertySchema("listPosts", "organization"),
  posts: z.array(
    z.object({
      id: z.string(),
      projectId: z.string().nullable().optional().describe("Project ID, null for no project, omitted if unavailable."),
      title: z.string(),
      slug: z.string().nullable(),
      excerpt: z.string().nullable().describe("Start of the post's markdown. Use get_post for the full content."),
      imageUrl: z.string().nullable().describe("Rendered image URL for image posts, null otherwise"),
      contentType: z.enum(CONTENT_TYPE_VALUES),
      status: z.enum(POST_STATUS_VALUES),
      publishedAt: z.iso
        .datetime({ offset: true })
        .nullable()
        .describe("First publication time, or null for a draft or when the API did not report it."),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
  ),
  pagination: apiResponsePropertySchema("listPosts", "pagination"),
});

export const listPostAuthorsSchema = z.strictObject({});

export const postAuthorListOutputSchema = z.object({
  organization: apiResponsePropertySchema("listPostAuthors", "organization"),
  authors: z
    .array(
      z.object({
        id: z.string().describe("Author ID to pass in authorIds on create_post or update_post."),
        name: z.string().describe("Author's display name."),
        slug: z.string().describe("Stable author handle; hosted Sites list the author's posts at /author/{slug}."),
        title: z.string().nullable().describe("Job title shown next to the name, or null when not set."),
      }),
    )
    .describe("Every author in the workspace, sorted by name."),
});

export const getPostSchema = z.strictObject({
  field: z
    .enum(["markdown", "content", "raw_html", "json"])
    .optional()
    .describe(
      "Read only this field. Pass markdown to read or edit the text: half the size, because the whole post repeats it as HTML. Large posts and fields come in chunks.",
    ),
  cursor: recordCursor,
  postId: z.string().min(1).describe("ID of the post to fetch, as returned by list_posts or create_post."),
});

export const postAgentReachOutput = apiObjectOutputSchema("getPostAgentReach").extend({
  unavailable: z.literal("not_live_on_notra_site").nullable(),
});

export const getPostAgentReachSchema = z.strictObject({
  postId: z.string().min(1).describe("The post ID (see list_posts)"),
  ...geoWindowShape,
});

const authorIdsSchema = z.array(z.string().min(1).max(64)).max(5);

function isHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

const postMetadataSchema = z.strictObject({
  coverImage: z
    .strictObject({
      url: z
        .string()
        .trim()
        .min(1)
        .max(2048)
        .refine((value) => value.startsWith("/api/uploads/") || isHttpsUrl(value), {
          error: "Use an https URL or a Notra upload path (/api/uploads/...)",
        })
        .describe("https URL of the image, or a Notra upload path (/api/uploads/...); plain http is rejected"),
      alt: z.string().max(300).optional().describe("Alt text. Defaults to empty."),
    })
    .nullable()
    .optional()
    .describe("Cover image; null removes it."),
  tags: z
    .array(z.string().max(40))
    .max(12)
    .optional()
    .describe(
      "Topic tags shown with the post on its Site. Replaces all current tags; duplicates are dropped case-insensitively. [] clears them.",
    ),
  excerpt: z
    .string()
    .max(300)
    .nullable()
    .optional()
    .describe(
      "Custom summary for post cards and meta descriptions. null or an empty string derives it from the first paragraph again.",
    ),
  authorIds: authorIdsSchema
    .optional()
    .describe(
      "Credited authors of a blog post or changelog, in display order, up to 5; replaces the current list and [] clears it. Use workspace author ids from list_post_authors, or credit a Notra Site's authors with their ref from list_site_authors, e.g. site:jane-doe; a post not published to a site yet accepts any of them, and refs the site doesn't have are dropped when it is published there. A post with no authors gets the site's defaultAuthorId on publish.",
    ),
  featured: z.boolean().optional().describe("Pin the post to the top of the blog index."),
  noindex: z.boolean().optional().describe("Ask search engines not to index the post and leave it out of the sitemap."),
  hidden: z
    .boolean()
    .optional()
    .describe(
      "Hide the post from site listings, feeds, sitemaps, search indexing and generated AI indexes. Its direct URL still works, so it is not private.",
    ),
  displayDate: z.iso
    .date("Expected a YYYY-MM-DD date")
    .nullable()
    .optional()
    .describe("Date shown on the post, as YYYY-MM-DD. null falls back to the publish date."),
});

const postProjectId = projectIdSchema
  .nullish()
  .describe("ID from list_projects. If omitted, ambiguous matches go to No project. Null forces No project.");

export const createPostSchema = z.strictObject({
  projectId: postProjectId,
  idempotencyKey: idempotencyKeySchema,
  title: z
    .string()
    .trim()
    .min(1)
    .max(POST_TITLE_MAX_LENGTH)
    .describe("Headline of the post, shown as its title in Notra and on any site it publishes to."),
  contentType: z
    .enum(CREATABLE_CONTENT_TYPE_VALUES)
    .describe(
      "Kind of post to create. Blog posts and changelogs can carry a slug and publish to sites; LinkedIn and X posts are short social posts.",
    ),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(POST_SLUG_MAX_LENGTH)
    .nullable()
    .optional()
    .describe(
      "Path segment the post uses in its URL, for blog posts and changelogs only. Notra normalizes it to lowercase letters, numbers and hyphens. Omit to let Notra derive one.",
    ),
  markdown: z
    .string()
    .max(POST_MARKDOWN_MAX_LENGTH)
    .optional()
    .describe("Post body in Markdown. Omit for an empty draft."),
  status: z
    .enum(POST_STATUS_VALUES)
    .optional()
    .describe(
      "Whether the post starts as a draft or is published right away. Omit to create a draft. Publishing can expose it on a hosted site.",
    ),
  metadata: postMetadataSchema
    .optional()
    .describe(
      "Site metadata, for blog posts and changelogs only; the API rejects it for other content types. Omitted fields keep their defaults: no cover, tags, excerpt or authors, not featured, hidden or noindex, and the publish date as display date.",
    ),
});

const updatePostInput = z.strictObject({
  postId: z.string().min(1).describe("ID of the post to change, as returned by list_posts or create_post."),
  title: z
    .string()
    .trim()
    .min(1)
    .max(POST_TITLE_MAX_LENGTH)
    .optional()
    .describe("Replacement headline for the post. Omit to keep the current title."),
  slug: z
    .string()
    .trim()
    .min(1)
    .max(POST_SLUG_MAX_LENGTH)
    .regex(POST_SLUG_PATTERN)
    .optional()
    .nullable()
    .describe(
      "Replacement path segment for the post URL, such as launch-week-recap. null clears it; omit to keep the current slug.",
    ),
  markdown: z
    .string()
    .min(1)
    .max(POST_MARKDOWN_MAX_LENGTH)
    .optional()
    .describe(
      "Full replacement body in Markdown. It overwrites the whole body, so send the complete text. Omit to keep the current content.",
    ),
  status: z
    .enum(["draft", "published"])
    .optional()
    .describe(
      "Move the post to draft or publish it. Publishing can expose it on a hosted site. Omit to keep the current status.",
    ),
  authorIds: authorIdsSchema
    .optional()
    .describe(
      "Replace the credited authors of a blog post or changelog, in display order; [] clears them and omitting it keeps them. Credit a Notra Site's authors with their ref from list_site_authors, e.g. site:jane-doe; a post not published to a site yet accepts any of them, and refs the site doesn't have are dropped when it is published there. A post with no authors gets the site's defaultAuthorId on publish. Use workspace author ids from list_post_authors or get_post. Same as metadata.authorIds; pass only one of them.",
    ),
  metadata: postMetadataSchema
    .optional()
    .describe(
      "Site metadata to change, for blog posts and changelogs only; the API rejects it for other content types. Send only the fields to change; the rest keep their current value.",
    ),
});

export const updatePostSchema = updatePostInput
  .refine(({ postId, ...changes }) => Object.values(changes).some((value) => value !== undefined), {
    message: "Provide at least one field to update",
  })
  .refine(({ authorIds, metadata }) => authorIds === undefined || metadata?.authorIds === undefined, {
    message: "Pass authorIds or metadata.authorIds, not both",
  });

export const deletePostSchema = z.strictObject({
  postId: z.string().min(1).describe("ID of the post to delete permanently, as returned by list_posts."),
});

export const generatePostSchema = z
  .strictObject({
    projectId: postProjectId,
    idempotencyKey: idempotencyKeySchema,
    contentType: z
      .enum(GENERATABLE_CONTENT_TYPE_VALUES)
      .describe("Kind of post Notra should write from the selected activity, such as a changelog or a LinkedIn post."),
    lookbackWindow: z
      .enum(["current_day", "yesterday", "last_7_days", "last_14_days", "last_30_days"])
      .optional()
      .describe(
        "How far back Notra looks for GitHub and Linear activity to write about. Defaults to the last 7 days. Ignored when pullRequest is set.",
      ),
    timezone: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .describe(
        "IANA timezone, such as America/New_York, that decides where current_day and yesterday start and end. Omit for the API default.",
      ),
    brandVoiceId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Deprecated; use brandIdentityId. Brand identity ID from list_brand_identities whose voice and tone to write in.",
      ),
    brandIdentityId: z
      .string()
      .min(1)
      .optional()
      .nullable()
      .describe(
        "Brand identity ID from list_brand_identities whose company details and tone shape the post. Omit or pass null to use the default brand identity.",
      ),
    repositoryIds: z
      .array(z.string().min(1))
      .optional()
      .describe("Repository IDs to include. Deprecated; prefer integrations.github IDs from list_integrations."),
    linearIntegrationIds: z
      .array(z.string().min(1))
      .optional()
      .describe(
        "Linear integration IDs, from the linear array of list_integrations, whose issues to include. Deprecated; prefer integrations.linear.",
      ),
    integrations: z
      .strictObject({
        github: z
          .array(z.string().min(1))
          .min(1)
          .optional()
          .describe("Connected GitHub integration IDs from list_integrations to include"),
        linear: z
          .array(z.string().min(1))
          .min(1)
          .optional()
          .describe("Linear integration IDs from the linear array of list_integrations to include"),
      })
      .optional()
      .describe(
        "Source integrations to draw activity from. Omit this and github to use every connected GitHub integration.",
      ),
    github: z
      .strictObject({
        repositories: z
          .array(
            z.strictObject({
              owner: z.string().min(1).describe("GitHub repository owner"),
              repo: z.string().min(1).describe("GitHub repository name"),
            }),
          )
          .min(1)
          .describe("Repositories to analyze, each as owner and repo"),
      })
      .optional()
      .describe(
        "Connected GitHub repositories to analyze, by owner and repo as returned by list_integrations, instead of integrations.github.",
      ),
    dataPoints: z
      .strictObject({
        includePullRequests: z.boolean().optional().describe("Include pull requests (default true)"),
        includeCommits: z.boolean().optional().describe("Include commits (default true)"),
        includeReleases: z.boolean().optional().describe("Include releases (default true)"),
        includeLinearData: z.boolean().optional().describe("Include Linear data (default false)"),
      })
      .optional()
      .describe(
        "Kinds of activity to collect from the selected sources. Keep at least one enabled. Ignored when pullRequest is set.",
      ),
    selectedItems: z
      .strictObject({
        commitShas: z
          .array(z.string().min(1))
          .optional()
          .describe(
            "Commit hashes to write about, as listed by list_github_activity with type commits. Limits generation to these commits.",
          ),
        pullRequestNumbers: z
          .array(
            z.strictObject({
              repositoryId: z
                .string()
                .min(1)
                .describe(
                  "GitHub integration ID, from list_integrations, of the repository that holds the pull request",
                ),
              number: z.number().int().min(1).describe("Pull request number in that repository, as shown on GitHub"),
            }),
          )
          .optional()
          .describe("Specific pull requests to include"),
        releaseTagNames: z
          .array(
            z.union([
              z.string().min(1),
              z.strictObject({
                repositoryId: z
                  .string()
                  .min(1)
                  .describe(
                    "GitHub integration ID, from list_integrations, of the repository that published the release",
                  ),
                tagName: z
                  .string()
                  .min(1)
                  .describe("Git tag of the release, such as v1.4.0, as listed by list_github_activity"),
              }),
            ]),
          )
          .optional()
          .describe("Specific release tags to include"),
        linearIssueIds: z
          .array(
            z.strictObject({
              integrationId: z
                .string()
                .min(1)
                .describe(
                  "Linear integration ID, from the linear array of list_integrations, that the issue comes from",
                ),
              issueId: z.string().min(1).describe("ID of the Linear issue to write about"),
            }),
          )
          .optional()
          .describe("Specific Linear issues to include"),
      })
      .optional()
      .describe(
        "Restrict generation to specific commits, pull requests, releases or Linear issues instead of everything in the lookback window.",
      ),
    pullRequest: z
      .strictObject({
        owner: z.string().min(1).describe("GitHub repository owner"),
        repo: z.string().min(1).describe("GitHub repository name"),
        number: z.number().int().min(1).describe("Pull request number"),
      })
      .optional()
      .describe(
        "Write about exactly this pull request in a connected repository, open or merged, whatever its age. Do not combine with integrations, repositoryIds, linearIntegrationIds, github or selectedItems; dataPoints and lookbackWindow do not apply.",
      ),
    brief: z
      .string()
      .min(1)
      .max(4000)
      .optional()
      .describe(
        "What the post should be about and cover, in your own words. Steers topic, angle and structure; facts still come from the sources.",
      ),
  })
  .refine(
    (input) =>
      !input.pullRequest ||
      !(
        input.repositoryIds?.length ||
        input.linearIntegrationIds?.length ||
        input.integrations?.github?.length ||
        input.integrations?.linear?.length ||
        input.github?.repositories?.length ||
        input.selectedItems
      ),
    {
      message:
        "pullRequest selects its own source. Do not combine it with integrations, repositoryIds, linearIntegrationIds, github or selectedItems.",
      path: ["pullRequest"],
    },
  );

export const createPostPullRequestSchema = z
  .strictObject({
    postId: z
      .string()
      .min(1)
      .describe(
        "ID of the blog post or changelog to open a pull request for, from list_posts or get_post_generation_status.",
      ),
    integrationId: z
      .string()
      .min(1)
      .optional()
      .describe(
        "GitHub integration ID, from the github array of list_integrations, of the repository to open the pull request in. Omit to use the repository the post was generated from, or the only one that publishes this content; required when several could.",
      ),
    github: z
      .strictObject({
        owner: z.string().min(1).describe("User or organization that owns the connected repository, such as vercel"),
        repo: z.string().min(1).describe("Name of the connected repository without the owner, such as next.js"),
      })
      .optional()
      .describe("Connected repository by owner and name, instead of integrationId"),
  })
  .refine(({ integrationId, github }) => !(integrationId && github), {
    message: "Provide either integrationId or github, not both",
    path: ["github"],
  });

export const getPostGenerationStatusSchema = z.strictObject({
  jobId: z.string().min(1).describe("ID of the job to check, from job.id in the generate_post response"),
});

export const uploadPostImageSchema = z
  .strictObject({
    url: z
      .url({ protocol: /^https$/, error: "Use a public https URL" })
      .max(POST_IMAGE_URL_MAX_LENGTH)
      .optional()
      .describe(
        "Public https URL of the image for Notra to download. Prefer this whenever the image is online: it costs no context. Redirects are followed up to 3 times and every hop must be public https.",
      ),
    base64: z
      .string()
      .trim()
      .min(1)
      .max(POST_IMAGE_BASE64_MAX_LENGTH)
      .optional()
      .describe(
        "Image bytes as base64 or a data: URL, for an image that is only local or that you generated. Up to about 3 MB of image; host anything larger and pass url instead.",
      ),
  })
  .refine(({ url, base64 }) => Boolean(url) !== Boolean(base64), {
    message: "Pass exactly one of url or base64",
  });

const coverImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(POST_IMAGE_URL_MAX_LENGTH)
  .refine((value) => value.startsWith("/api/uploads/") || isHttpsUrl(value), {
    error: "Use an https URL, such as one upload_image returned",
  });

export const setPostCoverSchema = z.strictObject({
  postId: z.string().min(1).describe("ID of the blog post or changelog, as returned by list_posts or create_post."),
  url: coverImageUrlSchema
    .nullable()
    .describe("https URL of the cover, usually the url upload_image returned. null removes the cover."),
  alt: z
    .string()
    .max(300)
    .optional()
    .describe("Alt text describing the cover for screen readers and search engines. Ignored when url is null."),
});
