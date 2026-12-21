import { composeFetch, hostValidationMiddleware, matchesPathPrefix } from "mcp-use";
import { MCP_BASE_PATH } from "../constants/http.js";
import { NOTRA_DASHBOARD_URL } from "../constants/geo.js";
import { SERVER_WEBSITE_URL } from "../constants/server.js";

const loopback = ["localhost", "127.0.0.1", "[::1]"];
const MAX_LOGGED_ORIGIN_LENGTH = 200;

// Compare serialized origins, never a suffix or the request's Host/forwarding headers.
// mcp-use's hostname-only allowlist skips GET and HEAD and accepts arbitrary ports.
// Host is only checked on local listeners: a hosted deployment is also reached through
// its platform hostnames, and Origin already stops a rebound page there.
export function protectMcpHttp(fetch: (request: Request) => Promise<Response>, resource: URL, local: boolean) {
  if (!["http:", "https:"].includes(resource.protocol)) throw new Error("Expected an HTTP(S) MCP resource URL");
  const allowed = new Set([
    resource.origin,
    SERVER_WEBSITE_URL,
    NOTRA_DASHBOARD_URL,
    "https://usenotra.com",
    "https://claude.ai",
    "https://www.claude.ai",
    "https://claude.com",
    "https://www.claude.com",
    "https://app.claude.com",
    "https://chatgpt.com",
    "https://chat.openai.com",
    "https://cursor.com",
    "https://www.cursor.com",
    "https://cursor.sh",
    "https://vscode.dev",
    "https://insiders.vscode.dev",
    "https://github.dev",
    "https://grok.com",
    "https://gemini.google.com",
    "https://www.perplexity.ai",
    "https://perplexity.ai",
    "https://chat.mistral.ai",
  ]);
  // The SDK OAuth gate runs before server.use(). Check the wire request first,
  // including workspace-scoped URLs, without changing public discovery or health checks.
  const guarded = composeFetch(fetch, async (request, next) => {
    if (request.method === "GET" && new URL(request.url).pathname === `${MCP_BASE_PATH}/server-card`) {
      return next();
    }
    const origin = request.headers.get("Origin");
    if (origin === null || allowed.has(origin) || isLoopbackOrigin(origin) || isAppOrigin(origin)) return next();
    console.warn("MCP request refused, origin not allowed:", describeOrigin(origin));
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Forbidden origin" } },
      { status: 403 },
    );
  });
  const handle = async (request: Request) =>
    matchesPathPrefix(request, MCP_BASE_PATH) ? guarded(request) : fetch(request);
  return local ? composeFetch(handle, hostValidationMiddleware(loopback)) : handle;
}

// The header is caller-controlled: log only its scheme and host, never userinfo, a path or a query.
function describeOrigin(origin: string): string {
  if (origin === "null") return origin;
  if (!URL.canParse(origin)) return "malformed";
  const { protocol, host } = new URL(origin);
  return `${protocol}//${host}`.slice(0, MAX_LOGGED_ORIGIN_LENGTH);
}

// Desktop apps and browser extensions send their own scheme (vscode-file:, chrome-extension:)
// and can't leave Origin out. Web pages, rebound or not, always have an http(s) or "null" origin.
function isAppOrigin(origin: string): boolean {
  return /^(?!https?:)[a-z][a-z0-9+.-]*:\/\/[^/?#\s,]+$/.test(origin);
}

function isLoopbackOrigin(origin: string): boolean {
  if (!URL.canParse(origin)) return false;
  const url = new URL(origin);
  return (
    url.origin === origin && (url.protocol === "http:" || url.protocol === "https:") && loopback.includes(url.hostname)
  );
}
