export const SITE_AUTHOR_PAGE_LAYOUT_VALUES = ["inline", "stacked"] as const;

/** blog.json author ids: what posts write as `author:` and the author page path segment. */
export const SITE_AUTHOR_ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** Mirrors the API's SITE_AUTHOR_AVATAR: a site path with one leading slash, or an https URL. */
export const SITE_AUTHOR_AVATAR_PATTERN = /^(?:\/(?!\/)|https:\/\/)/;
export const SITE_PATH_PATTERN = /^\/(?!\/)/;

export const SITE_AUTHOR_LINK_FIELDS = [
  "url",
  "x",
  "linkedin",
  "github",
  "youtube",
  "bluesky",
  "mastodon",
  "threads",
  "instagram",
] as const;

/**
 * publish_post_to_site waits at most this long for the publication job,
 * below the ~30 s MCP proxies such as Executor allow for a tool call.
 */
export const SITE_PUBLICATION_MAX_WAIT_SECONDS = 20;
export const SITE_PUBLICATION_POLL_MS = 2_000;
/** A job read still in flight at the deadline gets this long; then the last state is returned. */
export const SITE_PUBLICATION_READ_GRACE_MS = 5_000;
/** A publication job still queued or running; anything else is final. */
export const SITE_PUBLICATION_PENDING_STATUSES = new Set(["queued", "running"]);

/**
 * The API gives every Sites call up to 60 seconds, so writes wait a bit longer
 * instead of reporting a failure while the deployment is still being queued.
 */
export const SITE_WRITE_TIMEOUT_MS = 70_000;

/**
 * get_site_post_preview waits at most this long. MCP proxies such as Executor
 * stop waiting for a tool call after about 30 seconds, so the wait and its
 * last read have to finish well before that.
 */
export const POST_PREVIEW_MAX_WAIT_SECONDS = 20;
/** Larger waits from older instructions are still accepted, and cut to the maximum. */
export const POST_PREVIEW_ACCEPTED_WAIT_SECONDS = 60;
export const POST_PREVIEW_POLL_MS = 3_000;
/** A read still in flight at the deadline gets this long; then the last state is returned. */
export const POST_PREVIEW_READ_GRACE_MS = 5_000;
/** A preview build that ended without going live. */
export const POST_PREVIEW_STOPPED_STATUSES = new Set(["failed", "canceled", "expired", "superseded", "skipped"]);

export const SITE_HEX_COLOR_PATTERN = /^#(?:[0-9a-fA-F]{3}){1,2}$/;
export const SITE_LINK_HREF_PATTERN = /^(?:\/(?!\/)|https?:\/\/|mailto:)/;
export const SITE_THEME_PATTERN = /^(?:notra|\.\/themes\/[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?)$/;
