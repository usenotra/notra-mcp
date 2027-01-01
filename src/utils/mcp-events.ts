import { createHash } from "node:crypto";
import type { Context, Next } from "hono";
import {
  MCP_EVENT_CATALOG_MAX_ENTRIES,
  MCP_EVENT_CATALOG_TTL_MS,
  MCP_EVENTS_ERROR_CODES,
  MCP_EVENTS_EXTENSION,
  MCP_EVENTS_LOG_HEAD_SINCE,
  MCP_EVENTS_METHODS,
  MCP_EVENTS_POLL_DEFAULT_EVENTS,
  MCP_EVENTS_POLL_INTERVAL_MS,
  MCP_EVENTS_POLL_MAX_EVENTS,
  MCP_ROUTING_HEADERS_PROTOCOL_VERSION,
} from "../constants/mcp-events.js";
import { WEBHOOK_EVENT_VALUES } from "../constants/webhook.js";
import { NotraClient } from "../notra-client.js";
import type { AuthContext } from "../types/auth.js";
import type {
  EventCatalogResponse,
  McpEventsErrorCode,
  PollEventsRequest,
  SubscribeEventsRequest,
  UnsubscribeEventsRequest,
} from "../types/mcp-events.js";
import { NotraApiError } from "./api-error.js";
import { requestBearer, requestMessage } from "./http-request.js";
import { InvalidWorkspaceSelectionError, selectRequestOrganization } from "./organization.js";
import { getOrganizationScope, getRequestAuth, runInRequestScope } from "./request-scope.js";

type JsonRpcRequest = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
type EventsMethod = (typeof MCP_EVENTS_METHODS)[number];

class McpEventsFailure extends Error {
  constructor(
    readonly code: McpEventsErrorCode,
    message: string,
    readonly data?: Record<string, unknown>,
    readonly status = 200,
  ) {
    super(message);
  }
}

function isEventsMethod(method: unknown): method is EventsMethod {
  return (MCP_EVENTS_METHODS as readonly unknown[]).includes(method);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Reads a JSON-RPC request without consuming the body mcp-use still needs.
 * Register it after the body limit.
 */
async function peekRequest(c: Context): Promise<JsonRpcRequest | undefined> {
  if (c.req.method !== "POST") return undefined;
  const body = await requestMessage(c.req.raw);
  return isObject(body) ? body : undefined;
}

/** SEP-2243 header values: plain ASCII, or `=?base64?…?=` for anything else. */
function decodeHeaderValue(value: string): string {
  const match = /^=\?base64\?([A-Za-z0-9+/=]*)\?=$/i.exec(value);
  return match ? Buffer.from(match[1], "base64").toString("utf8") : value;
}

/**
 * Notra declares the extension both ways, in `initialize` and
 * `server/discover` results: `extensions` per the spec, `events` as ChatGPT
 * reads it.
 */
function withEventsCapability(message: unknown): unknown {
  if (!isObject(message) || !isObject(message.result) || !isObject(message.result.capabilities)) return message;
  const capabilities = message.result.capabilities;
  return {
    ...message,
    result: {
      ...message.result,
      capabilities: {
        ...capabilities,
        events: {},
        extensions: {
          ...(isObject(capabilities.extensions) ? capabilities.extensions : {}),
          [MCP_EVENTS_EXTENSION]: {},
        },
      },
    },
  };
}

async function advertiseCapability(response: Response): Promise<Response> {
  if (!response.ok) return response;
  const text = await response.text();
  const isStream = response.headers.get("content-type")?.includes("text/event-stream") ?? false;
  let body = text;
  try {
    body = isStream
      ? text
          .split("\n")
          .map((line) =>
            line.startsWith("data:")
              ? `data: ${JSON.stringify(withEventsCapability(JSON.parse(line.slice(5))))}`
              : line,
          )
          .join("\n")
      : JSON.stringify(withEventsCapability(JSON.parse(text)));
  } catch {
    body = text;
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * The spec's routing headers. `Mcp-Name` is required from the protocol
 * version that introduced it; older clients, such as ChatGPT today, may omit
 * it, but a header that is sent must match.
 */
function checkRoutingHeaders(c: Context, method: EventsMethod, params: Record<string, unknown>) {
  const required = (c.req.header("mcp-protocol-version") ?? "") >= MCP_ROUTING_HEADERS_PROTOCOL_VERSION;
  const mcpMethod = c.req.header("mcp-method");
  if (mcpMethod === undefined ? required : mcpMethod !== method) {
    throw new McpEventsFailure("header_mismatch", `Mcp-Method header must be ${method}`, undefined, 400);
  }
  if (method === "events/list") return;
  const header = c.req.header("mcp-name");
  if (header === undefined) {
    if (required) {
      throw new McpEventsFailure("header_mismatch", "Mcp-Name header is required", undefined, 400);
    }
    return;
  }
  if (decodeHeaderValue(header) !== params.name) {
    throw new McpEventsFailure("header_mismatch", "Mcp-Name header does not match params.name", undefined, 400);
  }
}

function requestAuth(auth: AuthContext, headers: Headers): AuthContext {
  if (auth.kind !== "apiKey") return auth;
  const organizationId = selectRequestOrganization(getOrganizationScope(), headers);
  return organizationId ? { ...auth, organizationId } : auth;
}

/** Maps a Notra API failure to the extension's JSON-RPC error. */
function toFailure(error: unknown): McpEventsFailure {
  if (error instanceof McpEventsFailure) return error;
  if (error instanceof InvalidWorkspaceSelectionError) return new McpEventsFailure("forbidden", error.message);
  if (!(error instanceof NotraApiError)) {
    return new McpEventsFailure("internal_error", error instanceof Error ? error.message : "Internal error");
  }
  const body = isObject(error.body) ? error.body : {};
  const code = typeof body.code === "string" && body.code in MCP_EVENTS_ERROR_CODES ? body.code : undefined;
  const reason = typeof body.reason === "string" ? body.reason : undefined;
  switch (code) {
    case "callback_endpoint_error":
      return new McpEventsFailure("callback_endpoint_error", error.message, { reason });
    case "not_found":
      return new McpEventsFailure("not_found", error.message, reason ? { kind: reason } : undefined);
    case "resource_exhausted":
      return new McpEventsFailure("resource_exhausted", error.message, { limit: reason ?? "subscriptions" });
    case "unsupported":
      return new McpEventsFailure("unsupported", error.message, { feature: reason ?? "deliveryMode" });
    case "invalid_params":
    case "forbidden":
      return new McpEventsFailure(code, error.message);
  }
  if (error.status === 401 || error.status === 403) return new McpEventsFailure("forbidden", error.message);
  if (error.status === 400) return new McpEventsFailure("invalid_params", error.message);
  if (error.status === 429) return new McpEventsFailure("resource_exhausted", error.message, { limit: "rate" });
  return new McpEventsFailure("internal_error", error.message);
}

function isEventName(name: string): name is (typeof WEBHOOK_EVENT_VALUES)[number] {
  return (WEBHOOK_EVENT_VALUES as readonly string[]).includes(name);
}

function isInvalidCursor(error: unknown) {
  return (
    error instanceof NotraApiError &&
    error.status === 400 &&
    isObject(error.body) &&
    error.body.error === "Invalid cursor"
  );
}

/**
 * `events/poll` over the workspace event log (`GET /v1/events`), which keeps
 * every event for 30 days, so any cursor it handed out can be resumed. A
 * `null` cursor starts from now: no events, and a cursor at the log's head.
 */
async function poll(client: NotraClient, params: PollEventsRequest) {
  const { name } = params;
  if (!isEventName(name)) {
    throw new McpEventsFailure("not_found", `Unknown event: ${name}`, { kind: "event" });
  }
  if (params.arguments != null && (!isObject(params.arguments) || Object.keys(params.arguments).length > 0)) {
    throw new McpEventsFailure("invalid_params", `${name} takes no arguments`);
  }
  if (params.cursor != null && (typeof params.cursor !== "string" || params.cursor.length === 0)) {
    throw new McpEventsFailure("invalid_params", "cursor must be a non-empty string or null");
  }
  for (const field of ["maxEvents", "maxAgeMs"] as const) {
    const value = params[field];
    if (value != null && (!Number.isSafeInteger(value) || value < (field === "maxEvents" ? 1 : 0))) {
      throw new McpEventsFailure(
        "invalid_params",
        `${field} must be a ${field === "maxEvents" ? "positive" : "non-negative"} integer`,
      );
    }
  }
  const limit = Math.min(params.maxEvents ?? MCP_EVENTS_POLL_DEFAULT_EVENTS, MCP_EVENTS_POLL_MAX_EVENTS);
  const fromNow = () => client.listEvents({ types: [name], since: MCP_EVENTS_LOG_HEAD_SINCE, limit: 1 });
  let truncated = false;
  let page;
  if (params.cursor == null) {
    page = await fromNow();
  } else {
    // An age past the epoch just means "everything the log still holds".
    const since =
      params.maxAgeMs == null ? undefined : new Date(Math.max(0, Date.now() - params.maxAgeMs)).toISOString();
    try {
      page = await client.listEvents({ types: [name], cursor: params.cursor, since, limit });
    } catch (error) {
      // A cursor the log can't read (corrupted, or from another server) resumes from now.
      if (!isInvalidCursor(error)) throw error;
      page = await fromNow();
      truncated = true;
    }
  }
  const events = params.cursor == null ? [] : page.events;
  return {
    resultType: "complete",
    events: events.map((event) => ({
      eventId: event.id,
      name: event.type,
      timestamp: event.createdAt,
      data: event.data,
    })),
    cursor: page.nextCursor,
    truncated,
    hasMore: params.cursor != null && page.hasMore,
    nextPollMs: MCP_EVENTS_POLL_INTERVAL_MS,
  };
}

type CatalogCache = Map<string, { catalog: EventCatalogResponse | Promise<EventCatalogResponse>; expiresAt: number }>;

async function listCatalog(client: NotraClient, catalogs: CatalogCache) {
  const auth = getRequestAuth();
  if (auth.kind !== "oauth") return client.listEventTypes();

  const now = Date.now();
  for (const [key, entry] of catalogs) {
    if (entry.expiresAt <= now) catalogs.delete(key);
  }
  const key = createHash("sha256")
    .update(JSON.stringify([auth.token, getOrganizationScope()]))
    .digest("hex");
  const cached = catalogs.get(key);
  if (cached) {
    if (!(cached.catalog instanceof Promise)) return cached.catalog;
    const catalog = await cached.catalog.catch(() => undefined);
    if (Array.isArray(catalog?.events) && cached.expiresAt > Date.now()) return catalog;
    return client.listEventTypes();
  }

  if (catalogs.size >= MCP_EVENT_CATALOG_MAX_ENTRIES) {
    const oldest = catalogs.keys().next().value;
    if (oldest !== undefined) catalogs.delete(oldest);
  }
  const pending = client.listEventTypes();
  const expiresAt = now + MCP_EVENT_CATALOG_TTL_MS;
  catalogs.set(key, { catalog: pending, expiresAt });
  try {
    const catalog = await pending;
    if (Array.isArray(catalog.events) && expiresAt > Date.now() && catalogs.get(key)?.catalog === pending) {
      catalogs.set(key, { catalog, expiresAt });
    }
    return catalog;
  } finally {
    if (catalogs.get(key)?.catalog === pending) catalogs.delete(key);
  }
}

async function dispatch(
  client: NotraClient,
  method: EventsMethod,
  params: Record<string, unknown>,
  catalogs: CatalogCache,
) {
  switch (method) {
    case "events/list": {
      const catalog = await listCatalog(client, catalogs);
      return { resultType: "complete", events: catalog.events };
    }
    case "events/poll":
      return poll(client, params as unknown as PollEventsRequest);
    case "events/subscribe": {
      const result = await client.subscribeEvents(params as unknown as SubscribeEventsRequest);
      return { resultType: "complete", ...result };
    }
    case "events/unsubscribe": {
      const { name, arguments: args, delivery } = params as unknown as UnsubscribeEventsRequest;
      await client.unsubscribeEvents({ name, arguments: args, delivery: { url: delivery?.url } });
      return { resultType: "complete" };
    }
  }
}

/**
 * Serves the MCP Events extension ahead of mcp-use: answers `events/list`,
 * `events/poll`, `events/subscribe` and `events/unsubscribe` through the Notra
 * API, and adds the extension to the `initialize` and `server/discover`
 * capabilities. Every other request passes through.
 */
export function mcpEvents() {
  const client = new NotraClient(getRequestAuth);
  const catalogs: CatalogCache = new Map();
  return async (c: Context, next: Next) => {
    const message = await peekRequest(c);
    if (message?.method === "initialize" || message?.method === "server/discover") {
      await next();
      c.res = await advertiseCapability(c.res);
      return;
    }
    if (!message || !isEventsMethod(message.method)) return next();

    const auth = await requestBearer(c.req.raw);
    // Unauthenticated calls get mcp-use's 401 and its OAuth challenge.
    if (!auth) return next();

    const method = message.method;
    // A notification can't receive the grant, so it subscribes nothing.
    if (message.id === undefined) return c.body(null, 202);
    const id = message.id;
    if (message.jsonrpc !== "2.0" || (typeof id !== "string" && typeof id !== "number")) {
      return c.json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } }, 400);
    }
    try {
      const params = message.params ?? {};
      if (!isObject(params) || (method !== "events/list" && typeof params.name !== "string")) {
        throw new McpEventsFailure("invalid_params", `${method} needs params with a name`);
      }
      checkRoutingHeaders(c, method, params);
      const result = await runInRequestScope(
        { auth: requestAuth(auth, c.req.raw.headers), signal: c.req.raw.signal },
        () => dispatch(client, method, params, catalogs),
      );
      return c.json({ jsonrpc: "2.0", id, result });
    } catch (error) {
      const failure = toFailure(error);
      return c.json(
        {
          jsonrpc: "2.0",
          id,
          error: {
            code: MCP_EVENTS_ERROR_CODES[failure.code],
            message: failure.message,
            ...(failure.data ? { data: failure.data } : {}),
          },
        },
        failure.status as 200 | 400,
      );
    }
  };
}
