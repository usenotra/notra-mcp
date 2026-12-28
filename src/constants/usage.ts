// Matches Notra web analytics: a session ends after 30 minutes without a request.
export const USAGE_SESSION_IDLE_MS = 30 * 60 * 1000;

// Caps the in-memory session table so a burst of callers can't grow it without bound.
export const USAGE_SESSION_MAX_ENTRIES = 10_000;

export const USAGE_LOOKUP_TIMEOUT_MS = 1500;
export const USAGE_LOOKUP_RETRY_MS = 10_000;
export const USAGE_LOOKUP_MAX_PENDING = 32;
