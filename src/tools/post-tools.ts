import {
  listPostsSchema,
  listPostAuthorsSchema,
  postAuthorListOutputSchema,
  getPostSchema,
  getPostAgentReachSchema,
  postAgentReachOutput,
  createPostSchema,
  updatePostSchema,
  deletePostSchema,
  generatePostSchema,
  getPostGenerationStatusSchema,
  createPostPullRequestSchema,
  postSummaryListOutputSchema,
  setPostCoverSchema,
  uploadPostImageSchema,
} from "../schemas/post.js";
import { POST_STATUS_VALUES } from "../constants/post.js";
import type { ToolRegistry } from "../types/server.js";
import { shareJsonSchema } from "../utils/json-schema-cache.js";

import type { NotraClient } from "../notra-client.js";

import { handleError } from "../utils/mcp.js";
import { chartView } from "../utils/views.js";
import { toPostSummaryList } from "../utils/post-summary.js";
import { apiOutputSchema } from "../utils/output-schema.js";
import { postReadOutput } from "../schemas/pagination.js";
import { readRecord } from "../utils/pagination.js";

export function registerPostTools(server: ToolRegistry, client: NotraClient) {
  server.tool(
    {
      name: "list_posts",
      description:
        "List post summaries from Notra, drafts and published posts alike unless status narrows it, with optional filters for sorting, pagination, content type, and brand identity. Returns posts (id, title, slug, excerpt, imageUrl, contentType, status, publishedAt, createdAt, updatedAt), pagination (currentPage, nextPage, previousPage, totalPages, totalItems) and the organization. publishedAt is the first publication time, null for drafts or when unavailable. Use get_post for full content.",
      annotations: {
        title: "List Posts",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listPostsSchema),
      outputSchema: shareJsonSchema(postSummaryListOutputSchema),
    },
    // The API lists only published posts without a status; agents mostly
    // work on drafts, and the filter says omitting it includes every status.
    ({ status, ...params }) =>
      handleError(async () =>
        toPostSummaryList(await client.listPosts({ ...params, status: status ?? [...POST_STATUS_VALUES] })),
      ),
  );

  server.tool(
    {
      name: "list_post_authors",
      description:
        "List workspace authors by name. Pass their ids in metadata.authorIds on create_post or update_post for a blog post or changelog. For authors defined on a hosted site instead, use list_site_authors and its site: refs. Create workspace authors in the dashboard.",
      annotations: {
        title: "List Post Authors",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(listPostAuthorsSchema),
      outputSchema: shareJsonSchema(postAuthorListOutputSchema),
    },
    () => handleError(async () => postAuthorListOutputSchema.parse(await client.listPostAuthors())),
  );

  server.tool(
    {
      name: "get_post",
      description:
        "Get a single post by its ID. Large records or an explicit field return post.chunk instead. Pass post.nextCursor as cursor with the same field until null. Join chunks before parsing JSON. Returns post (id, title, slug, contentType, status, timestamps; content holds rendered HTML for text posts or the image URL for image posts, markdown the source of text posts, htmlUrl and rawHtml the generated HTML of image posts, metadata the site metadata of blog posts and changelogs) and the organization. metadata.authors lists the credited authors; ids starting with site: are authors from the post's Notra Site (see list_site_authors). githubSync is the latest background sync of the post's edits to its GitHub pull request or branch (status queued, running, succeeded or failed, with error), or null.",
      annotations: {
        title: "Get Post",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getPostSchema),
      outputSchema: shareJsonSchema(postReadOutput),
    },
    ({ postId, field, cursor }) =>
      handleError(async () => {
        const result = await client.getPost(postId);
        return { ...result, post: result.post && readRecord(result.post, field, cursor) };
      }),
  );

  server.tool(
    {
      name: "get_post_agent_reach",
      description:
        "Get AI traffic to one post's live page on its Notra Site, including its Markdown copy: crawler, citation (assistants reading it while answering someone) and referral (people clicking through from an AI answer) totals, a per-source breakdown and the daily timeseries. Defaults to the last 30 days. Returns agentReach (postId, siteId, path, url, configured, totals, sources, points) and the organization. agentReach is null when the post isn't live on a Notra Site; configured is false when AI traffic tracking is off.",
      annotations: {
        title: "Get Post Agent Reach",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getPostAgentReachSchema),
      outputSchema: shareJsonSchema(postAgentReachOutput),
      ...chartView(
        "post-agent-reach",
        "AI crawler, citation and referral traffic for one post",
        "Loading post reach",
        "Post reach ready",
      ),
    },
    ({ postId, ...params }) =>
      handleError(async () => {
        const result = await client.getPostAgentReach(postId, params);
        return { ...result, unavailable: result.agentReach ? null : "not_live_on_notra_site" };
      }),
  );

  server.tool(
    {
      name: "create_post",
      description:
        "Create a post directly from your own title and markdown, without AI generation. Omit markdown to create an empty draft to fill in later with update_post. Slugs and metadata (cover image, tags, excerpt, authors, featured, noindex, hidden, displayDate) are only accepted for blog posts and changelogs. Setting status to published can expose the post on a hosted site and request a visibility rescan. Returns the new post in the same shape as get_post, with the organization.",
      annotations: {
        title: "Create Post",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(createPostSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createPost")),
    },
    ({ idempotencyKey, ...body }) => handleError(() => client.createPost(body, idempotencyKey)),
  );

  server.tool(
    {
      name: "update_post",
      description:
        "Update a post's title, slug, markdown, publication status, or site metadata (cover image, tags, excerpt, authors, featured, noindex, hidden, displayDate). Changes to title, slug, markdown, or metadata also sync a post linked to GitHub: an open pull request gets a new commit, and a repository set to publish directly gets a direct commit when its live branch allows one. Otherwise, including closed or merged pull requests, GitHub is left as is and no new pull request is opened. Publishing can expose content on a hosted site and request a visibility rescan. The GitHub sync runs in the background after the post is saved: the response's githubSync is the sync this update queued (queued or running), or the post's latest sync when the update queued none (null if it was never synced), and get_post shows how it ended (succeeded, or failed with error). Quick successive updates collapse into one sync of the newest version, and a sync GitHub turned away retries on its own at nextAttemptAt, so don't resend the update to retry it. Returns the updated post in the same shape as get_post, with githubSync and the organization.",
      annotations: {
        title: "Update Post",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(updatePostSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updatePost")),
    },
    ({ postId, authorIds, metadata, ...body }) =>
      handleError(() =>
        client.updatePost(
          postId,
          authorIds === undefined ? { ...body, metadata } : { ...body, metadata: { ...metadata, authorIds } },
        ),
      ),
  );

  server.tool(
    {
      name: "upload_image",
      description:
        "Store an image in the workspace and get a public https URL for it, to use in a post's markdown as ![alt text](url) or as its cover with set_post_cover. Pass exactly one of url (a public https image Notra downloads; prefer it, it costs no context) or base64 (for a local or generated image, up to about 3 MB). JPEG, PNG, GIF, WebP, AVIF and HEIC are accepted, SVG is not; images are optimized like dashboard uploads and HEIC becomes JPEG. The URL is public and permanent even while the post is a draft, so don't upload anything private. Returns image (url, mimeType, bytes) and the organization.",
      annotations: {
        title: "Upload Image",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(uploadPostImageSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("uploadPostImage")),
    },
    (body) => handleError(() => client.uploadPostImage(body)),
  );

  server.tool(
    {
      name: "set_post_cover",
      description:
        "Set or remove the cover image of a blog post or changelog, shown on post cards, at the top of the post on its Site and in social previews. Pass url (usually from upload_image) with alt text, or url null to remove the cover. Same as update_post with metadata.coverImage, including the GitHub sync of a linked post. Returns the updated post in the same shape as get_post, with githubSync and the organization.",
      annotations: {
        title: "Set Post Cover",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(setPostCoverSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("updatePost")),
    },
    ({ postId, url, alt }) =>
      handleError(() =>
        client.updatePost(postId, { metadata: { coverImage: url === null ? null : { url, alt: alt ?? "" } } }),
      ),
  );

  server.tool(
    {
      name: "delete_post",
      description:
        "Permanently delete a post by its ID. No tool can restore it, and if the post is published on a hosted site it can disappear from there too, so confirm with the user first. Returns id, the deleted post's ID, and the organization.",
      annotations: {
        title: "Delete Post",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: true,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(deletePostSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("deletePost")),
    },
    ({ postId }) => handleError(() => client.deletePost(postId)),
  );

  server.tool(
    {
      name: "generate_post",
      description:
        "Queue an async job in which Notra writes a post from your GitHub and Linear activity. Returns the job (id, status, contentType, lookbackWindow, postId, error) and the organization, not the post. Poll get_post_generation_status until it completes; job.postId then holds the new post. Pass pullRequest to write about one pull request, and brief to say what the post should cover. Then create_post_pull_request can put a blog post or changelog into a draft pull request; it opens in the repository the post was generated from when that is one repository, otherwise pass integrationId from the github array of list_integrations.",
      annotations: {
        title: "Generate Post",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: false,
      },
      inputSchema: shareJsonSchema(generatePostSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createPostGeneration")),
    },
    ({ idempotencyKey, ...params }) => handleError(() => client.generatePost(params, idempotencyKey)),
  );

  server.tool(
    {
      name: "create_post_pull_request",
      description:
        "Open a draft GitHub pull request for a saved blog post or changelog, using the repository's configured content path, site metadata and images. It is always a draft and never merged. Calling it again for the same post and repository updates its open pull request instead of opening another. Without integrationId or github, it uses the repository of the post's open or earlier pull request, else the one connected repository the post was generated from, else the only connected repository that publishes this content type; when that is still ambiguous it fails with 400; pass integrationId from the github array of list_integrations (the error lists them when the key can read integrations). Returns pullRequest (number, url, branchName, path, and operation, which says whether it was created or updated) and the organization.",
      annotations: {
        title: "Create Post Pull Request",
        readOnlyHint: false,
        openWorldHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(createPostPullRequestSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("createPostPullRequest")),
    },
    ({ postId, ...body }) => handleError(() => client.createPostPullRequest(postId, body)),
  );

  server.tool(
    {
      name: "get_post_generation_status",
      description:
        "Check a post generation job started by generate_post. Returns job (id, status, postId once the post exists, error and errorCode on failure, completedAt) and events, the job's event log (type, message, createdAt). status moves from queued to running and ends as completed, failed or skipped; then fetch job.postId with get_post.",
      annotations: {
        title: "Get Post Generation Status",
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
      inputSchema: shareJsonSchema(getPostGenerationStatusSchema),
      outputSchema: shareJsonSchema(apiOutputSchema("getPostGeneration")),
    },
    ({ jobId }) => handleError(() => client.getPostGenerationStatus(jobId)),
  );
}
