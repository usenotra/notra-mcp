import { createHash } from "node:crypto";
import type { McpPeerInfo } from "@usenotra/geo/mcp";
import type { Context, Next } from "hono";
import { getRequestBag } from "mcp-use";
import {
  DISCOVERY_CACHE_MAX_ENTRIES,
  DISCOVERY_CACHE_MAX_REQUEST_BYTES,
  DISCOVERY_METHODS,
  DISCOVERY_RESPONSE_HEADERS,
} from "../constants/http.js";
import type { DiscoveryReply, ListUsage } from "../types/discovery.js";
import { parseBearerToken } from "./auth.js";
import { trackCachedList } from "./mcp-usage.js";
import { getOrganizationScope, getRequestToolsets } from "./request-scope.js";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function discoveryRequest(c: Context) {
  if (c.req.method !== "POST") return;
  const length = Number(c.req.header("content-length"));
  if (!Number.isSafeInteger(length) || length <= 0 || length > DISCOVERY_CACHE_MAX_REQUEST_BYTES) return;
  const { authInfo, parsedBody: body } = getRequestBag(c.req.raw);
  const enabled = getRequestToolsets();
  if (!authInfo?.extra?.auth || !enabled || !isObject(body) || body.jsonrpc !== "2.0") return;
  if (parseBearerToken(c.req.header("authorization")) !== authInfo.token) return;
  const { method, id, params = {} } = body;
  if (typeof method !== "string" || !DISCOVERY_METHODS.has(method)) return;
  if (typeof id !== "string" && !Number.isSafeInteger(id)) return;
  if (Object.keys(body).some((key) => !["jsonrpc", "method", "id", "params"].includes(key))) return;
  if (!isObject(params) || (method !== "initialize" && Object.keys(params).some((key) => key !== "_meta"))) return;
  const { _meta: meta = {} } = params;
  if (!isObject(meta)) return;
  const { progressToken } = meta;
  if (progressToken !== undefined && typeof progressToken !== "string" && !Number.isSafeInteger(progressToken)) return;
  const list = method.endsWith("/list");
  if (!list && progressToken !== undefined) return;
  const key = createHash("sha256")
    .update(
      JSON.stringify([
        method,
        list ? Object.entries(meta).filter(([name]) => name.startsWith("io.modelcontextprotocol/")) : params,
        new URL(c.req.url).origin,
        [...enabled].sort(),
        getOrganizationScope() !== undefined,
        c.req.query("schemas") === "full",
        c.req.header("content-type"),
        c.req.header("accept"),
        c.req.header("mcp-protocol-version"),
        c.req.header("mcp-method"),
        c.req.header("mcp-name"),
      ]),
    )
    .digest("hex");
  return { key, id: JSON.stringify(id), method, params, authInfo };
}

async function readReply(response: Response, method: string, id: string): Promise<DiscoveryReply | undefined> {
  if (response.status !== 200) return;
  const headers = response.headers;
  const stream = headers.get("content-type") === "text/event-stream";
  if (!stream && headers.get("content-type") !== "application/json") return;
  if ([...headers.keys()].some((key) => !DISCOVERY_RESPONSE_HEADERS.has(key))) return;
  const text = await response.clone().text();
  const start = stream ? "event: message\ndata: " : "";
  const end = stream ? "}\n\n" : "}";
  if (!text.startsWith(`${start}{"result":{`) || !text.endsWith(`,"jsonrpc":"2.0","id":${id}${end}`)) {
    return;
  }
  if (method === "tools/list") {
    if (!text.startsWith(`${start}{"result":{"tools":[`)) return;
    if (stream && text.indexOf("\n", start.length) !== text.length - 2) return;
  } else {
    const { result } = JSON.parse(text.slice(start.length));
    if (method === "initialize" || method === "server/discover") {
      if (!isObject(result.capabilities)) return;
    } else if (!Array.isArray(result[method.split("/")[0]]) || result.nextCursor !== undefined) {
      return;
    }
  }
  return {
    prefix: Buffer.from(text.slice(0, -id.length - end.length)),
    end,
    headers: new Headers(headers),
  };
}

function listUsage(reply: DiscoveryReply): ListUsage | undefined {
  try {
    const { result } = JSON.parse(reply.prefix.toString("utf8", reply.prefix.indexOf("{")) + "0}");
    if (!Array.isArray(result.tools) || result.nextCursor !== undefined) return;
    return {
      tools: result.tools.map(({ name, description, _meta }: Record<string, unknown>) => ({
        name,
        description,
        _meta,
      })),
      responseBytes: Buffer.byteLength(JSON.stringify({ tools: result.tools })),
    };
  } catch {
    return;
  }
}

export function cacheDiscovery(serverInfo: McpPeerInfo) {
  const replies = new Map<string, DiscoveryReply>();
  const track = trackCachedList(serverInfo);
  return async (c: Context, next: Next) => {
    const request = discoveryRequest(c);
    if (!request) return next();
    const { key, id, method, params, authInfo } = request;
    const cached = replies.get(key);
    if (!cached) {
      await next();
      const reply = await readReply(c.res, method, id).catch(() => undefined);
      if (reply) {
        replies.set(key, reply);
        if (replies.size > DISCOVERY_CACHE_MAX_ENTRIES) replies.delete(replies.keys().next().value!);
      }
      return;
    }
    replies.delete(key);
    if (method === "tools/list") {
      cached.usage ??= listUsage(cached);
      if (!cached.usage) return next();
    }
    replies.set(key, cached);
    if (cached.usage) await track(authInfo, c.req.raw.headers, params, cached.usage);
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(cached.prefix);
        controller.enqueue(Buffer.from(id + cached.end));
        controller.close();
      },
    });
    return new Response(body, { headers: cached.headers });
  };
}
