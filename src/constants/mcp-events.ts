/** The MCP Events extension (SEP-3415). */
export const MCP_EVENTS_EXTENSION = "io.modelcontextprotocol/events";

/** The first protocol version whose clients must send `Mcp-Name` (SEP-2243). */
export const MCP_ROUTING_HEADERS_PROTOCOL_VERSION = "2026-07-28";

export const MCP_EVENTS_METHODS = ["events/list", "events/poll", "events/subscribe", "events/unsubscribe"] as const;

export const MCP_EVENT_CATALOG_TTL_MS = 5 * 60_000;
export const MCP_EVENT_CATALOG_MAX_ENTRIES = 128;

/** `nextPollMs` when nothing more is waiting. */
export const MCP_EVENTS_POLL_INTERVAL_MS = 30_000;

/** Events per poll without `maxEvents`, and the most one poll returns (the event log's page size). */
export const MCP_EVENTS_POLL_DEFAULT_EVENTS = 50;
export const MCP_EVENTS_POLL_MAX_EVENTS = 100;

/**
 * A `since` no event has reached: the event log then returns no events and a
 * cursor at its head, which is what a poll with `cursor: null` ("from now") needs.
 */
export const MCP_EVENTS_LOG_HEAD_SINCE = "9999-12-31T00:00:00Z";

/** JSON-RPC codes from the extension's error table. */
export const MCP_EVENTS_ERROR_CODES = {
  invalid_params: -32602,
  method_not_found: -32601,
  header_mismatch: -32020,
  not_found: -32023,
  forbidden: -32024,
  resource_exhausted: -32025,
  unsupported: -32026,
  // ChatGPT's docs list -32015; we follow the spec.
  callback_endpoint_error: -32027,
  internal_error: -32603,
} as const;
