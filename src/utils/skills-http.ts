import { createHash } from "node:crypto";
import type { Context, Next } from "hono";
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
import { authenticateBearerToken, parseBearerToken } from "./auth.js";
import { getMcpResourceUrl, getOAuthConfig } from "./oauth-config.js";

type RpcMessage = { id?: unknown; method?: unknown; params?: { uri?: unknown; cursor?: unknown } };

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

/** Reads the JSON-RPC body without buffering more than the HTTP body limit allows; larger bodies are refused later. */
async function readMessages(c: Context): Promise<RpcMessage[]> {
  const stream = c.req.method === "POST" ? c.req.raw.clone().body : null;
  if (!stream) return [];
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.byteLength;
    if (size > MCP_JSON_BODY_LIMIT_BYTES) {
      await stream.cancel().catch(() => {});
      return [];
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

function encodeCursor(offset: number): string {
  return Buffer.from(String(offset)).toString("base64url");
}

function decodeCursor(cursor: unknown): number | undefined {
  if (cursor === undefined) return 0;
  if (typeof cursor !== "string") return undefined;
  const offset = Number(Buffer.from(cursor, "base64url").toString("utf8"));
  return Number.isSafeInteger(offset) && offset > 0 && encodeCursor(offset) === cursor ? offset : undefined;
}

function listCursors(messages: RpcMessage[]): Map<unknown, unknown> {
  return new Map(
    messages
      .filter((message) => message.method === "skills/list" && message.id !== undefined)
      .map((message) => [message.id, message.params?.cursor]),
  );
}

function paginate(message: Record<string, unknown>, cursors: Map<unknown, unknown>): Record<string, unknown> {
  if (!cursors.has(message.id)) return message;
  const result = message.result as { skills?: unknown } | undefined;
  if (!Array.isArray(result?.skills)) return message;
  const offset = decodeCursor(cursors.get(message.id));
  if (offset === undefined || offset > result.skills.length) {
    const { result: _result, ...rest } = message;
    return { ...rest, error: { code: -32602, message: "Invalid cursor" } };
  }
  const end = offset + SKILLS_LIST_PAGE_SIZE;
  const { nextCursor: _nextCursor, ...page } = result as Record<string, unknown>;
  return {
    ...message,
    result: {
      ...page,
      skills: result.skills.slice(offset, end),
      ...(end < result.skills.length && { nextCursor: encodeCursor(end) }),
    },
  };
}

function withCacheFields(message: Record<string, unknown>): Record<string, unknown> {
  const { result } = message as { result?: Record<string, unknown> };
  if (typeof result !== "object" || result === null) return message;
  return { ...message, result: { ttlMs: SKILLS_CACHE_TTL_MS, cacheScope: SKILLS_CACHE_SCOPE, ...result } };
}

function rewriteMessage(message: unknown, cursors: Map<unknown, unknown>, cacheableIds: Set<unknown>): unknown {
  if (typeof message !== "object" || message === null) return message;
  const page = paginate(message as Record<string, unknown>, cursors);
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
  const messages = requests.filter(readsSkills);
  if (!messages.length && !requests.some(({ method }) => method === "tools/list")) return next();

  const token = parseBearerToken(c.req.header("authorization"));
  const auth = token ? await authenticateBearerToken(token, getOAuthConfig()).catch(() => undefined) : undefined;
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
  const cursors = listCursors(messages);
  if (cacheableIds.size > 0 || cursors.size > 0) {
    c.res = await rewriteResponse(c.res, (message) => rewriteMessage(message, cursors, cacheableIds));
  }
}
