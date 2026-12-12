import timers from "node:timers/promises";
import { getRequestSignal } from "./request-scope.js";
import {
  POST_PREVIEW_MAX_WAIT_SECONDS,
  POST_PREVIEW_POLL_MS,
  POST_PREVIEW_READ_GRACE_MS,
  POST_PREVIEW_STOPPED_STATUSES,
} from "../constants/site.js";
import type { SitePostPreview, SitePostPreviewResponse } from "../types/site.js";

/** The latest build is serving, or it stopped: nothing left to wait for. */
function postPreviewSettled(preview: SitePostPreview | null): boolean {
  return !preview || preview.latestLive || preview.deleting || POST_PREVIEW_STOPPED_STATUSES.has(preview.status);
}

/**
 * Polls until the preview settles or `waitSeconds` pass, so agents without a
 * shell can wait for a build in one call. The wait never exceeds
 * POST_PREVIEW_MAX_WAIT_SECONDS, and a read still running
 * POST_PREVIEW_READ_GRACE_MS after the deadline is abandoned for the last
 * state read, so the whole call stays below MCP proxy timeouts. Read errors
 * are never swallowed.
 */
export async function waitForPostPreview(
  read: (timeoutMs?: number) => Promise<SitePostPreviewResponse>,
  waitSeconds: number,
  pollMs = POST_PREVIEW_POLL_MS,
): Promise<SitePostPreviewResponse> {
  if (waitSeconds <= 0) return read();
  const deadline = Date.now() + Math.min(waitSeconds, POST_PREVIEW_MAX_WAIT_SECONDS) * 1000;
  const cutoff = deadline + POST_PREVIEW_READ_GRACE_MS;
  // The request's own timeout ends after the cutoff, so it frees the request
  // without ever being the error the caller sees.
  const readTimeout = () => Math.max(cutoff - Date.now(), 0) + POST_PREVIEW_READ_GRACE_MS;
  let result = await read(readTimeout());
  for (;;) {
    const remaining = deadline - Date.now();
    if (postPreviewSettled(result.preview) || remaining <= 0) {
      return result;
    }
    // A short wait still gets its read at the deadline.
    await timers.setTimeout(Math.min(pollMs, remaining), undefined, { signal: getRequestSignal() });
    const next = read(readTimeout());
    let timer: Parameters<typeof clearTimeout>[0];
    const cutOff = new Promise<undefined>((resolve) => {
      timer = setTimeout(resolve, Math.max(cutoff - Date.now(), 0));
    });
    const settled = await Promise.race([next, cutOff]).finally(() => clearTimeout(timer));
    if (!settled) {
      next.catch(() => {});
      return result;
    }
    result = settled;
  }
}
