import type { AuthContext } from "./auth.js";
import type { Toolset } from "./toolset.js";

export interface RequestTimeoutOptions {
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface RequestOptions<
  B = Record<string, string | number | boolean | null | undefined>,
> extends RequestTimeoutOptions {
  params?: object;
  body?: B;
  idempotencyKey?: string;
  /** Skip the selected workspace header, for endpoints that work without one. */
  withoutOrganization?: boolean;
}

export type McpClientInfo = { name?: string; version?: string };

/** The MCP tool call a Notra API request runs for, sent to the API as usage metadata. */
export type McpCallScope = {
  tool: string;
  callId: string;
  client?: McpClientInfo;
};

export type RequestScope = {
  toolsets?: ReadonlySet<Toolset>;
  mcpCall?: McpCallScope;
  /** The MCP client that sent the request, as the usage tracker resolved it. */
  mcpClient?: McpClientInfo;
  isToolVisible?: (name: string) => boolean;
  signal?: AbortSignal;
  auth?: AuthContext;
  organizationScope?: string;
};
