// Matches Notra web analytics: a session ends after 30 minutes without a request.
export const USAGE_SESSION_IDLE_MS = 30 * 60 * 1000;

// Headers that tell the Notra API which MCP tool call, and which MCP client, a request runs for.
// The API records them with the verified workspace and key for internal usage stats.
export const MCP_TOOL_HEADER = "X-Notra-Mcp-Tool";
export const MCP_CALL_ID_HEADER = "X-Notra-Mcp-Call-Id";
export const MCP_CLIENT_HEADER = "X-Notra-Mcp-Client";
export const MCP_CLIENT_VERSION_HEADER = "X-Notra-Mcp-Client-Version";
export const MCP_CLIENT_HEADER_MAX_LENGTH = 128;

// Caps the in-memory session table so a burst of callers can't grow it without bound.
export const USAGE_SESSION_MAX_ENTRIES = 10_000;
