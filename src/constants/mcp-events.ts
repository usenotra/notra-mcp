/** The MCP Events extension (SEP-3415). */
export const MCP_EVENTS_EXTENSION = "io.modelcontextprotocol/events";

/** The first protocol version whose clients must send `Mcp-Name` (SEP-2243). */
export const MCP_ROUTING_HEADERS_PROTOCOL_VERSION = "2026-07-28";

export const MCP_EVENTS_METHODS = ["events/list", "events/subscribe", "events/unsubscribe"] as const;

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
