import { setImmediate } from "node:timers/promises";
import { trackMcpTransport } from "@usenotra/geo/mcp";
import type { McpAnalyticsOptions, McpPeerInfo, McpTransportLike } from "@usenotra/geo/mcp";
import type { Context, HonoRequest, Next } from "hono";
import type { OAuthAuthInfo } from "mcp-use/oauth";
import type { AuthContext } from "../types/auth.js";
import type { ListUsage } from "../types/discovery.js";
import type { NotraMcpServer } from "../types/server.js";
import { requestBearer, requestMessage } from "./http-request.js";
import { createUsageSessions } from "./usage-session.js";
import { workspaceSessionId } from "./usage-workspace.js";

const CLIENT_INFO_META_KEY = "io.modelcontextprotocol/clientInfo";

// Shared by `instrumentMcpUsage` and `trackInitialize`, so a 2025-era client's
// handshake lands in the same session as the calls that follow it.
const resolveSession = createUsageSessions();

type UsageRequest = {
  method: string;
  params: unknown;
  authInfo?: OAuthAuthInfo;
  /** Verified caller, for requests that run before mcp-use authenticates them. */
  auth?: AuthContext;
  headers?: Headers;
  client?: McpPeerInfo;
  responseBytes?: number;
};

function readPeer(value: unknown): McpPeerInfo | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { name, version } = value as Record<string, unknown>;
  if (typeof name !== "string" || name.length === 0) return undefined;
  return { name, version: typeof version === "string" ? version : "" };
}

function metaClient(params: unknown): McpPeerInfo | undefined {
  if (!params || typeof params !== "object") return undefined;
  const meta = (params as { _meta?: Record<string, unknown> })._meta;
  return readPeer(meta?.[CLIENT_INFO_META_KEY]);
}

async function bodyClient(request: HonoRequest | undefined): Promise<McpPeerInfo | undefined> {
  const body: unknown = await request?.json().catch(() => undefined);
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  return metaClient((body as { params?: unknown }).params);
}

function usageOptions(serverInfo: McpPeerInfo, isKnownTool: (name: string) => boolean): McpAnalyticsOptions {
  return {
    token: process.env.NOTRA_GEO_TOKEN ?? "",
    identify: ({ authInfo }) => {
      const auth = authInfo?.extra?.auth as AuthContext | undefined;
      return auth?.kind === "oauth" ? auth.userId : undefined;
    },
    beforeSend: (event) => ({
      ...event,
      errorMessage: undefined,
      server: event.server ?? serverInfo,
      target:
        event.method === "tools/call" && event.target !== undefined && !isKnownTool(event.target)
          ? "unknown"
          : event.target,
    }),
    onError: () => console.warn("MCP usage delivery failed"),
  };
}

async function track<T>(
  options: McpAnalyticsOptions,
  request: UsageRequest,
  run: () => Promise<T>,
  toResult: (value: T) => unknown,
): Promise<T> {
  if (!options.token) return run();
  const secret = process.env.NOTRA_MCP_USAGE_SECRET?.trim();
  const usageSecret = secret && secret.length >= 32 ? secret : undefined;
  const auth = request.auth ?? (request.authInfo?.extra?.auth as AuthContext | undefined);
  const session = resolveSession(auth, request.headers, Date.now(), request.client ?? metaClient(request.params));
  const client = request.client ?? metaClient(request.params) ?? session?.client;
  const protocolVersion = request.headers?.get("mcp-protocol-version") ?? undefined;
  // Each request gets a fresh tracked transport, so without a session id the
  // SDK would give every request its own random session. The SDK keeps each
  // transport's batcher until the transport closes, so the sink has a `close`.
  const sink: McpTransportLike = {
    sessionId: session?.id,
    onmessage: () => {},
    send: async () => {},
    close: async () => {},
  };
  let durationMs: number;
  const transport = trackMcpTransport(sink, {
    ...options,
    beforeSend: (event) =>
      options.beforeSend?.({
        ...event,
        durationMs: usageSecret ? durationMs : event.durationMs,
        responseBytes: request.responseBytes ?? event.responseBytes,
        errorMessage: usageSecret ? undefined : event.errorMessage,
        client: event.client ?? client,
        protocolVersion: event.protocolVersion ?? protocolVersion,
      }) ?? null,
  });
  transport.onmessage?.(
    { jsonrpc: "2.0", id: 0, method: request.method, params: request.params },
    { authInfo: request.authInfo },
  );
  const started = performance.now();
  async function send(message: unknown) {
    durationMs = Math.round(performance.now() - started);
    try {
      if (usageSecret && auth && session) {
        await setImmediate();
        transport.sessionId = await workspaceSessionId(auth, request.headers, session.id, usageSecret);
      }
      await transport.send(message);
    } finally {
      await transport.close?.();
    }
  }
  try {
    const value = await run();
    void send({ jsonrpc: "2.0", id: 0, result: toResult(value) }).catch(options.onError);
    return value;
  } catch (error) {
    void send({
      jsonrpc: "2.0",
      id: 0,
      error: { code: -32603, message: error instanceof Error ? error.message : "Internal error" },
    }).catch(options.onError);
    throw error;
  }
}

export function instrumentMcpUsage(
  server: NotraMcpServer,
  serverInfo: McpPeerInfo,
  isKnownTool: (name: string) => boolean,
): void {
  const options = usageOptions(serverInfo, isKnownTool);
  server.use("mcp:tools/list", async (ctx, next) =>
    track(
      options,
      {
        method: "tools/list",
        params: ctx.params,
        authInfo: ctx.auth,
        headers: ctx.req?.raw.headers,
        client: await bodyClient(ctx.req),
      },
      next,
      (tools) => ({ tools }),
    ),
  );
  server.use("mcp:tools/call", async (ctx, next) =>
    track(
      options,
      {
        method: "tools/call",
        params: ctx.params,
        authInfo: ctx.auth,
        headers: ctx.req?.raw.headers,
        client: await bodyClient(ctx.req),
      },
      next,
      (result) => (ctx.params.name === "create_webhook_endpoint" ? { isError: result.isError } : result),
    ),
  );
  server.use("mcp:resources/read", async (ctx, next) =>
    track(
      options,
      {
        method: "resources/read",
        params: ctx.params,
        authInfo: ctx.auth,
        headers: ctx.req?.raw.headers,
        client: await bodyClient(ctx.req),
      },
      next,
      (result) => result,
    ),
  );
}

export function trackCachedList(serverInfo: McpPeerInfo) {
  const options = usageOptions(serverInfo, () => true);
  return (authInfo: OAuthAuthInfo, headers: Headers, params: unknown, { tools, responseBytes }: ListUsage) =>
    track(
      options,
      { method: "tools/list", params, authInfo, headers, responseBytes },
      async () => tools,
      (listing) => ({ tools: listing }),
    );
}

export function trackInitialize(serverInfo: McpPeerInfo) {
  const options = usageOptions(serverInfo, () => true);
  return async (c: Context, next: Next) => {
    if (c.req.method !== "POST") return next();
    const body = await requestMessage(c.req.raw);
    const message = body && typeof body === "object" ? (body as { method?: unknown; params?: unknown }) : undefined;
    if (message?.method !== "initialize") return next();
    const params = (message.params ?? {}) as { protocolVersion?: unknown; clientInfo?: unknown };
    const auth = await requestBearer(c.req.raw);
    await track(
      options,
      { method: "initialize", params, auth, headers: c.req.raw.headers, client: readPeer(params.clientInfo) },
      async () => {
        await next();
        if (!c.res.ok) throw new Error(`HTTP ${c.res.status}`);
      },
      () => ({ protocolVersion: params.protocolVersion, serverInfo }),
    ).catch((error: unknown) => {
      if (c.res.ok) throw error;
    });
  };
}
