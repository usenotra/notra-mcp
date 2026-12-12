import timers from "node:timers/promises";
import { getRequestSignal } from "./request-scope.js";
import {
  SITE_PUBLICATION_MAX_WAIT_SECONDS,
  SITE_PUBLICATION_PENDING_STATUSES,
  SITE_PUBLICATION_POLL_MS,
} from "../constants/site.js";
import type { SitePublicationResponse } from "../types/site.js";

/**
 * Reads the publication job until it succeeded or failed, or until
 * `waitSeconds` (at most SITE_PUBLICATION_MAX_WAIT_SECONDS) pass, so one tool
 * call usually returns the pull request. Returns the latest state either way.
 */
export async function waitForSitePublication(
  first: SitePublicationResponse,
  read: () => Promise<SitePublicationResponse>,
  waitSeconds: number,
  pollMs = SITE_PUBLICATION_POLL_MS,
): Promise<SitePublicationResponse> {
  const deadline = Date.now() + Math.min(Math.max(waitSeconds, 0), SITE_PUBLICATION_MAX_WAIT_SECONDS) * 1000;
  let result = first;
  for (;;) {
    const remaining = deadline - Date.now();
    if (!SITE_PUBLICATION_PENDING_STATUSES.has(result.status ?? "") || remaining <= 0) {
      return result;
    }
    await timers.setTimeout(Math.min(pollMs, remaining), undefined, { signal: getRequestSignal() });
    result = await read();
  }
}
