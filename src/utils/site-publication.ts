import timers from "node:timers/promises";
import { getRequestSignal } from "./request-scope.js";
import {
  SITE_PUBLICATION_MAX_WAIT_SECONDS,
  SITE_PUBLICATION_PENDING_STATUSES,
  SITE_PUBLICATION_POLL_MS,
  SITE_PUBLICATION_READ_GRACE_MS,
} from "../constants/site.js";
import type { SitePublicationResponse } from "../types/site.js";

type PublicationRequest = (timeoutMs: number) => Promise<SitePublicationResponse>;

/**
 * Runs `start` (the publish or the first read), then reads the job until it
 * succeeded or failed, or until `waitSeconds` (at most
 * SITE_PUBLICATION_MAX_WAIT_SECONDS) pass, and returns the latest state. One
 * budget covers the whole call: it starts before `start`, which may use all of
 * it, and a read still running SITE_PUBLICATION_READ_GRACE_MS after the
 * deadline is abandoned for the last state, so the call stays below MCP proxy
 * timeouts. Read errors are never swallowed.
 */
export async function waitForSitePublication(
  start: PublicationRequest,
  read: PublicationRequest,
  waitSeconds: number,
  pollMs = SITE_PUBLICATION_POLL_MS,
): Promise<SitePublicationResponse> {
  const startedAt = Date.now();
  const deadline = startedAt + Math.min(Math.max(waitSeconds, 0), SITE_PUBLICATION_MAX_WAIT_SECONDS) * 1000;
  const cutoff = deadline + SITE_PUBLICATION_READ_GRACE_MS;
  const budgetEnd = startedAt + SITE_PUBLICATION_MAX_WAIT_SECONDS * 1000 + SITE_PUBLICATION_READ_GRACE_MS;
  let result = await start(Math.max(budgetEnd - Date.now(), 1));
  for (;;) {
    const remaining = deadline - Date.now();
    if (!SITE_PUBLICATION_PENDING_STATUSES.has(result.status ?? "") || remaining <= 0) {
      return result;
    }
    await timers.setTimeout(Math.min(pollMs, remaining), undefined, { signal: getRequestSignal() });
    // The request's own timeout ends after the cutoff, so it frees the request
    // without ever being the error the caller sees.
    const next = read(Math.max(cutoff - Date.now(), 0) + SITE_PUBLICATION_READ_GRACE_MS);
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
