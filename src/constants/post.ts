export const POST_STATUS_VALUES = ["draft", "published"] as const;

export const CONTENT_TYPE_VALUES = [
  "changelog",
  "linkedin_post",
  "twitter_post",
  "blog_post",
  "investor_update",
  "image",
] as const;

export const GENERATABLE_CONTENT_TYPE_VALUES = [
  "changelog",
  "blog_post",
  "linkedin_post",
  "twitter_post",
  "image",
] as const;

export const CREATABLE_CONTENT_TYPE_VALUES = ["blog_post", "changelog", "linkedin_post", "twitter_post"] as const;

export const POST_EXCERPT_LENGTH = 280;

/** The API's limits for a post's title, slug and markdown, the same on create and update. */
export const POST_TITLE_MAX_LENGTH = 120;
export const POST_SLUG_MAX_LENGTH = 160;
export const POST_MARKDOWN_MAX_LENGTH = 100_000;
export const POST_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The API gives opening a post's pull request up to 150 seconds. */
export const POST_PULL_REQUEST_TIMEOUT_MS = 160_000;

/** The API's limit for an image URL, both the upload_image source and a cover image. */
export const POST_IMAGE_URL_MAX_LENGTH = 2048;
/**
 * Base64 must fit in one MCP request (MCP_JSON_BODY_LIMIT_BYTES, 4 MiB), so the
 * tool caps it below the API's own limit: about 3 MB of image.
 */
export const POST_IMAGE_BASE64_MAX_LENGTH = 4_000_000;
/** Downloading and optimizing a large image takes a while on the API side. */
export const POST_IMAGE_UPLOAD_TIMEOUT_MS = 120_000;
