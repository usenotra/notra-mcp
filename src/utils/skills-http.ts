import { createHash } from "node:crypto";
import type { Context, Next } from "hono";
import { getRequestBag } from "mcp-use";
import {
  bearerAuthChallengeResponse,
  getOAuthProtectedResourceMetadataUrl,
  OAuthError,
  OAuthErrorCode,
} from "mcp-use/oauth";
import { MCP_JSON_BODY_LIMIT_BYTES } from "../constants/http.js";
import {
  FIRST_CACHEABLE_PROTOCOL_VERSION,
  SKILL_KEY_CHECK_MAX_ENTRIES,
  SKILL_KEY_CHECK_TIMEOUT_MS,
  SKILL_KEY_CHECK_TTL_MS,
  SKILL_METHODS,
  SKILL_URI_PREFIX,
  SKILLS_CACHE_SCOPE,
  SKILLS_LIST_PAGE_SIZE,
  SKILLS_CACHE_TTL_MS,
} from "../constants/skills.js";
import { NOTRA_API_BASE } from "../notra-client.js";
import { requestBearer } from "./http-request.js";
import { getMcpResourceUrl, getOAuthConfig } from "./oauth-config.js";
import { runInRequestScope } from "./request-scope.js";

type RpcMessage = {
  id?: unknown;
  method?: unknown;
  params?: { _meta?: Record<string, unknown>; uri?: unknown };
};

const verifiedKeys = new Map<string, number>();

function readsSkills(message: RpcMessage): boolean {
  if (typeof message.method !== "string") return false;
  if (SKILL_METHODS.has(message.method)) return true;
  return (
    message.method === "resources/read" &&
    typeof message.params?.uri === "string" &&
    message.params.uri.startsWith(SKILL_URI_PREFIX)
  );
}

async function readMessages(c: Context): Promise<RpcMessage[] | null> {
  if (c.req.method !== "POST") return [];
  const { parsedBody } = getRequestBag(c.req.raw);
  if (parsedBody !== undefined && Number(c.req.header("content-length")) <= MCP_JSON_BODY_LIMIT_BYTES) {
    return [parsedBody]
      .flat()
      .filter((message): message is RpcMessage => typeof message === "object" && message !== null);
  }
  const stream = c.req.raw.clone().body;
  if (!stream) return [];
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.byteLength;
    if (size > MCP_JSON_BODY_LIMIT_BYTES) {
      void c.req.raw.body?.cancel().catch(() => {});
      return null;
    }
    chunks.push(chunk);
  }
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
  } catch {
    return [];
  }
  return [body].flat().filter((message): message is RpcMessage => typeof message === "object" && message !== null);
}

/**
 * mcp-use only checks that an API key is non-empty, and every tool call is
 * checked by the Notra API. Skill and tool discovery never reach the API, so ask it once
 * per key and remember a valid answer for a few minutes.
 */
async function apiKeyStatus(token: string): Promise<"valid" | "invalid" | "unknown"> {
  const hash = createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  if ((verifiedKeys.get(hash) ?? 0) > now) return "valid";
  let response: Response;
  try {
    response = await fetch(`${NOTRA_API_BASE}/v1/me/workspaces`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      signal: AbortSignal.timeout(SKILL_KEY_CHECK_TIMEOUT_MS),
    });
  } catch {
    return "unknown";
  }
  await response.body?.cancel();
  if (response.status === 401) return "invalid";
  // 403 means the key is valid but not bound to one workspace, which skills don't need.
  if (!response.ok && response.status !== 403) return "unknown";
  verifiedKeys.delete(hash);
  verifiedKeys.set(hash, now + SKILL_KEY_CHECK_TTL_MS);
  if (verifiedKeys.size > SKILL_KEY_CHECK_MAX_ENTRIES) {
    verifiedKeys.delete(verifiedKeys.keys().next().value!);
  }
  return "valid";
}

function invalidKeyResponse(): Response {
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(new URL(getMcpResourceUrl(getOAuthConfig())));
  return bearerAuthChallengeResponse(new OAuthError(OAuthErrorCode.InvalidToken, "Invalid API key"), {
    resourceMetadataUrl,
  });
}

function paginate(message: Record<string, unknown>): Record<string, unknown> {
  const result = message.result as { skills?: unknown } | undefined;
  if (!Array.isArray(result?.skills) || result.skills.length <= SKILLS_LIST_PAGE_SIZE) return message;
  // mcp-use 2.14 applies the SDK cursor before returning up to 100 entries.
  // Keep our smaller page and resume after its last URI using the SDK wire format.
  const skills = result.skills.slice(0, SKILLS_LIST_PAGE_SIZE);
  const nextCursor = Buffer.from(`after:${skills.at(-1).uri}`).toString("base64url");
  return { ...message, result: { ...result, skills, nextCursor } };
}

function withCacheFields(message: Record<string, unknown>): Record<string, unknown> {
  const { result } = message as { result?: Record<string, unknown> };
  if (typeof result !== "object" || result === null) return message;
  return { ...message, result: { ...result, ttlMs: SKILLS_CACHE_TTL_MS, cacheScope: SKILLS_CACHE_SCOPE } };
}

function rewriteMessage(message: unknown, listIds: Set<unknown>, cacheableIds: Set<unknown>): unknown {
  if (typeof message !== "object" || message === null) return message;
  const reply = message as Record<string, unknown>;
  const page = listIds.has(reply.id) ? paginate(reply) : reply;
  return cacheableIds.has(page.id) ? withCacheFields(page) : page;
}

function rewriteJson(body: unknown, rewrite: (message: unknown) => unknown): unknown {
  return Array.isArray(body) ? body.map(rewrite) : rewrite(body);
}

async function rewriteResponse(response: Response, rewrite: (message: unknown) => unknown): Promise<Response> {
  const body = await response.text();
  let text: string;
  try {
    text = response.headers.get("content-type")?.includes("text/event-stream")
      ? body.replace(/^data:(.*)$/gm, (_line, data: string) => `data: ${JSON.stringify(rewrite(JSON.parse(data)))}`)
      : JSON.stringify(rewriteJson(JSON.parse(body), rewrite));
  } catch {
    text = body;
  }
  const headers = new Headers(response.headers);
  headers.delete("content-length");
  return new Response(text, { status: response.status, statusText: response.statusText, headers });
}

/**
 * Skill requests and tool discovery need a key the Notra API accepts.
 * OAuth tokens are verified by mcp-use against AuthKit; a missing or
 * malformed token is refused by mcp-use itself.
 */
export async function skillsHttpMiddleware(c: Context, next: Next) {
  const requests = await readMessages(c);
  if (requests === null) {
    return c.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: `Request body exceeds the ${MCP_JSON_BODY_LIMIT_BYTES / (1024 * 1024)} MiB limit`,
        },
      },
      413,
    );
  }
  // mcp-use removes the protocol envelope before tools/call middleware runs.
  const [request] = requests;
  if (
    requests.length === 1 &&
    request?.method === "tools/call" &&
    request.params?._meta?.["io.modelcontextprotocol/logLevel"] === "debug"
  ) {
    return runInRequestScope({ debugRequested: true }, next);
  }
  const messages = requests.filter(readsSkills);
  if (!messages.length && !requests.some(({ method }) => method === "tools/list")) return next();

  const auth = await requestBearer(c.req.raw);
  if (auth?.kind === "apiKey") {
    const status = await apiKeyStatus(auth.token);
    if (status === "invalid") return invalidKeyResponse();
    if (status === "unknown") {
      return c.json(
        { jsonrpc: "2.0", error: { code: -32000, message: "Could not verify the API key, try again later" }, id: null },
        502,
      );
    }
  }

  await next();
  if (!c.res.ok) return;
  const version = c.req.header("mcp-protocol-version");
  const cacheableIds = new Set(
    version !== undefined && version >= FIRST_CACHEABLE_PROTOCOL_VERSION
      ? messages
          .filter((message) => SKILL_METHODS.has(message.method as string) && message.id !== undefined)
          .map((message) => message.id)
      : [],
  );
  const listIds = new Set(
    messages
      .filter((message) => message.method === "skills/list" && message.id !== undefined)
      .map((message) => message.id),
  );
  if (cacheableIds.size > 0 || listIds.size > 0) {
    c.res = await rewriteResponse(c.res, (message) => rewriteMessage(message, listIds, cacheableIds));
  }
}
