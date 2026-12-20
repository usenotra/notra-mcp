import { apiErrorSchema } from "../schemas/api.js";

/** A failed API call, with the status and body for callers that map them. */
export class NotraApiError extends Error {
  override name = "NotraApiError";

  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
  }
}

/** An API error that names a delay (Retry-After) after which the same request may succeed. */
export class RetryableApiError extends NotraApiError {
  override name = "RetryableApiError";

  constructor(
    message: string,
    status: number,
    body: unknown,
    readonly retryAfterSeconds: number,
  ) {
    super(message, status, body);
  }
}

/**
 * Builds the message an agent sees for a failed API call. Keeps the HTTP
 * status, the machine-readable `code`, the API's `recovery` hint and the
 * `Retry-After` delay, so an agent can tell "wait and retry" (409, 429) apart
 * from "needs a plan or credits" (402, 403) and "fix the input" (400).
 */
export function describeApiError(response: Response, data: unknown, describeMessage: (message: string) => string) {
  const body = apiErrorSchema.safeParse(data).data;
  const fallback = `HTTP ${response.status}: ${response.statusText}`;
  const message = readApiErrorMessage(data) ?? fallback;
  const gated = response.status === 404 && /^.+ is not available for this workspace(?: yet)?\.?$/.test(message);
  const described = describeMessage(message);
  // Workspace-selection errors are already rewritten into full instructions.
  if (described !== message) {
    return described;
  }

  const parts = [message];
  if (message !== fallback) {
    const status = gated ? "403: feature not enabled for this workspace or plan" : response.status;
    parts[0] = `${message} (HTTP ${status}${body?.code ? `, ${body.code}` : ""})`;
  } else if (body?.code) {
    parts[0] = `${message} (${body.code})`;
  }
  if (body?.recovery) {
    parts.push(body.recovery);
  }
  const retryAfter = retryAfterSeconds(response.headers.get("retry-after"));
  if (retryAfter !== undefined) {
    parts.push(`Retry after ${retryAfter}s.`);
  }
  return parts.join(" ");
}

/** The API's own error message, if the body carries one. */
export function readApiErrorMessage(data: unknown): string | undefined {
  const body = apiErrorSchema.safeParse(data).data;
  return body?.message ?? body?.error;
}

export function retryAfterSeconds(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(0, Math.ceil(seconds));
  }
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}
