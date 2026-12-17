import {
  MCP_CALL_ID_HEADER,
  MCP_CLIENT_HEADER,
  MCP_CLIENT_HEADER_MAX_LENGTH,
  MCP_CLIENT_VERSION_HEADER,
  MCP_TOOL_HEADER,
} from "../constants/usage.js";
import { getMcpCall } from "./request-scope.js";

/** Header values must be printable ASCII, and client names come from the client. */
function headerValue(value: string | undefined): string | undefined {
  const cleaned = value
    ?.replace(/[^\x20-\x7e]/g, "?")
    .trim()
    .slice(0, MCP_CLIENT_HEADER_MAX_LENGTH);
  return cleaned ? cleaned : undefined;
}

/**
 * Names the MCP tool call and client a Notra API request runs for. The API
 * stores these with the workspace and key it verified, never the arguments.
 */
export function mcpCallHeaders(): Record<string, string> {
  const call = getMcpCall();
  if (!call) return {};
  const headers: Record<string, string> = { [MCP_TOOL_HEADER]: call.tool, [MCP_CALL_ID_HEADER]: call.callId };
  const name = headerValue(call.client?.name);
  const version = headerValue(call.client?.version);
  if (name) headers[MCP_CLIENT_HEADER] = name;
  if (name && version) headers[MCP_CLIENT_VERSION_HEADER] = version;
  return headers;
}
