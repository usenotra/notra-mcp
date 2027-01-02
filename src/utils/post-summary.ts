import { isDeepStrictEqual } from "node:util";
import { POST_EXCERPT_LENGTH } from "../constants/post.js";
import type { NotraClient } from "../notra-client.js";
import type { ListPostsParams, Post, PostSummary, PostSummaryListResponse } from "../types/api.js";
import { NotraApiError } from "./api-error.js";

function excerptOf(markdown: string | null): string | null {
  const text = markdown?.replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > POST_EXCERPT_LENGTH ? `${text.slice(0, POST_EXCERPT_LENGTH - 1).trimEnd()}…` : text;
}

function toPostSummary(post: Post | PostSummary): PostSummary {
  const isImage = post.contentType === "image";
  const summary = "imageUrl" in post;
  return {
    id: post.id,
    projectId: post.projectId,
    title: post.title,
    slug: post.slug,
    excerpt: summary ? post.excerpt : isImage ? null : excerptOf(post.markdown),
    imageUrl: summary ? post.imageUrl : isImage ? post.content || null : null,
    contentType: post.contentType,
    status: post.status,
    publishedAt: post.publishedAt ?? null,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

export async function listPostSummaries(
  client: NotraClient,
  params: ListPostsParams,
): Promise<PostSummaryListResponse> {
  const response = await client.listPostSummaries(params).catch((error: unknown) => {
    if (
      error instanceof NotraApiError &&
      error.status === 404 &&
      isDeepStrictEqual(error.body, { error: "Not found" })
    ) {
      return client.listPosts(params);
    }
    throw error;
  });
  return {
    organization: response.organization,
    posts: response.posts.map(toPostSummary),
    pagination: response.pagination,
  };
}
