#!/usr/bin/env node
/**
 * Compares the Notra OpenAPI spec against the routes this MCP server exposes.
 *
 * Run `npm run build` first. The script instantiates the built `NotraClient`
 * against a recording `fetch`, calls every public method with placeholder
 * arguments, and collects the `METHOD /path` pairs it produces. Those are
 * matched against the spec and against `client.<method>(` references made by
 * tools that `createServer()` really registers, either directly or through
 * helper functions those tools call. Unregistered tool modules and unused
 * helpers never count as coverage.
 *
 * Exit code 1 when a spec route has no tool, or when the client calls a route
 * the spec does not know (unless listed in PENDING_API_ROUTES).
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NotraClient } from "../build/notra-client.js";
import { createServer } from "../build/server.js";
import { loadSpec } from "./load-openapi-spec.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PLACEHOLDER = "__P__";
const HTTP_METHODS = ["get", "post", "put", "patch", "delete"];
const CLIENT_INTERNALS = new Set(["constructor", "request", "requestText", "withApprovalDetails", "geoPath"]);

/** Spec routes deliberately not exposed as MCP tools. */
const EXCLUDED_SPEC_ROUTES = {
  "GET /v1/chats": "chat history belongs in the dashboard or API, not the content MCP surface",
  "GET /v1/chats/{chatId}": "chat history belongs in the dashboard or API",
  "GET /v1/chats/by-external": "external-channel chat lookup remains available through the API",
  "GET /v2/agent-chats": "agent sessions remain available through the API",
  "POST /v1/chats": "general-purpose agent execution is not exposed through MCP",
  "POST /v1/chats/{chatId}": "agent continuation and approvals are not exposed through MCP",
  "POST /v1/webhooks": "signing-secret creation belongs in the dashboard",
  "POST /v1/geo/ingest/token": "credential issuance belongs in the dashboard",
  "POST /v1/geo/ingest/rotate-token": "credential rotation belongs in the dashboard",
  "GET /v1/status": "unauthenticated reachability probe, no value inside an authenticated MCP session",
  "GET /v1/pricing": "keyless plan estimates are available through the public API without an MCP connection",
  "POST /v1/feedback":
    "API-key variant; the spec directs agents to the organization feedback URL used by submit_feedback",
  "POST /v2/eve/v1/session":
    "general-purpose agent execution can invoke dynamically discovered third-party tools; dashboard only",
  "POST /v2/eve/v1/session/{sessionId}":
    "general-purpose agent continuation can invoke dynamically discovered third-party tools; dashboard only",
  "GET /v1/projects/{projectId}/geo/visibility/prompt-results":
    "unbounded full answers; list_geo_prompt_result_summaries and get_geo_prompt_result_detail cover it",
  "GET /v2/eve/v1/session/{sessionId}/stream":
    "NDJSON event stream, cannot be surfaced through a request/response tool",
  "POST /v1/geo/handoffs":
    "agent hand-off runs before MCP is connected and needs an agent registration token, not an MCP session",
  "GET /v1/geo/handoffs/{handoffId}": "agent hand-off polling needs the same agent registration token",
  "POST /v1/geo/handoffs/{handoffId}/claim": "agent hand-off claim links need the same agent registration token",
  "POST /v1/posts/images":
    "new in notra#4043; an upload_post_image tool (URL or base64 input) is a separate follow-up, not part of this change",
};

/** Routes covered by code that does not go through NotraClient. */
const MANUAL_COVERAGE = {
  "POST /v1/feedback/{organizationSlug}": ["submit_feedback"],
};

/** Client routes the production API has not shipped yet. Remove entries once they appear in the spec. */
const PENDING_API_ROUTES = {
  "PATCH /v1/sites/{siteId}/settings": "Site settings awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/members": "Members and invitations awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/invitations": "Members and invitations awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/alerts": "Alerts awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/alerts/destinations": "Alerts awaiting API deployment (usenotra/notra#4037)",
  "POST /v1/alerts": "Alerts awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/alerts/{alertId}": "Alerts awaiting API deployment (usenotra/notra#4037)",
  "DELETE /v1/alerts/{alertId}": "Alerts awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/projects/{projectId}/geo/languages":
    "GEO languages and products awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/projects/{projectId}/geo/products":
    "GEO languages and products awaiting API deployment (usenotra/notra#4037)",
  "POST /v1/projects/{projectId}/geo/products":
    "GEO languages and products awaiting API deployment (usenotra/notra#4037)",
  "PATCH /v1/projects/{projectId}/geo/products/{productId}":
    "GEO languages and products awaiting API deployment (usenotra/notra#4037)",
  "DELETE /v1/projects/{projectId}/geo/products/{productId}":
    "GEO languages and products awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/competitors/ignored":
    "Ignored competitors awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/projects/{projectId}/geo/prompts/translations":
    "Prompt translations awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/prompts/translations/{language}/{promptId}/selected":
    "Prompt translations awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/prompts/translations/{language}/{promptId}":
    "Prompt translations awaiting API deployment (usenotra/notra#4037)",
  "DELETE /v1/projects/{projectId}/geo/prompts/translations/{language}/{promptId}":
    "Prompt translations awaiting API deployment (usenotra/notra#4037)",
  "POST /v1/projects/{projectId}/geo/prompts/translations/translate":
    "Prompt translations awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/search-console/property":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/search-console/data":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "POST /v1/projects/{projectId}/geo/search-console/sync":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "DELETE /v1/projects/{projectId}/geo/search-console/connection":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "GET /v1/projects/{projectId}/geo/bing-webmaster/sites":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "PUT /v1/projects/{projectId}/geo/bing-webmaster/site":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "POST /v1/projects/{projectId}/geo/bing-webmaster/sync":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
  "DELETE /v1/projects/{projectId}/geo/bing-webmaster/connection":
    "Search engine actions awaiting API deployment (usenotra/notra#4037)",
};

function normalizeSpecPath(specPath) {
  return specPath.replace(/\{[^}]+\}/g, PLACEHOLDER);
}

function listSpecRoutes(spec) {
  const routes = new Map();
  for (const [specPath, item] of Object.entries(spec.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = item[method];
      if (!operation) continue;
      const key = `${method.toUpperCase()} ${specPath}`;
      routes.set(`${method.toUpperCase()} ${normalizeSpecPath(specPath)}`, {
        key,
        tag: operation.tags?.[0] ?? "untagged",
        operationId: operation.operationId ?? "",
        summary: operation.summary ?? "",
      });
    }
  }
  return routes;
}

async function recordClientRoutes() {
  const originalFetch = globalThis.fetch;
  const recorded = new Map();
  let current;
  let hit = false;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    const key = `${(init?.method ?? "GET").toUpperCase()} ${decodeURIComponent(url.pathname)}`;
    if (!recorded.has(key)) recorded.set(key, new Set());
    recorded.get(key).add(current);
    hit = true;
    return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
  };

  try {
    const client = new NotraClient("coverage-token", "http://coverage.invalid");
    const methods = Object.getOwnPropertyNames(NotraClient.prototype).filter(
      (name) => !CLIENT_INTERNALS.has(name) && typeof client[name] === "function",
    );
    for (const name of methods) {
      current = name;
      const arity = client[name].length;
      // Path params want strings, query/body params want objects. Start with all
      // strings and swap trailing arguments for objects until a request is made.
      for (let objectArgs = 0; objectArgs <= arity; objectArgs++) {
        hit = false;
        const args = Array.from({ length: arity }, (_, i) => (i >= arity - objectArgs ? {} : PLACEHOLDER));
        try {
          await client[name](...args);
        } catch {
          // Response-shape errors are irrelevant; only the recorded request matters.
        }
        if (hit) break;
      }
      if (!hit) throw new Error(`NotraClient.${name} never issued a request with placeholder arguments`);
    }
    return { recorded, methods };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function collectSourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name);
      return entry.isDirectory() ? collectSourceFiles(full) : entry.name.endsWith(".ts") ? [full] : [];
    }),
  );
  return files.flat();
}

/** Tool names the built server registers at runtime. */
async function listRegisteredTools() {
  process.env.NOTRA_MCP_TOOLSETS = "content,geo,autopilot,settings,admin";
  process.env.NOTRA_MCP_ENABLE_OUTREACH = "true";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (new URL(url).pathname !== "/v1/me/workspaces") throw new Error("Unexpected request during discovery");
    return Response.json({});
  };
  try {
    return await discoverTools();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function discoverTools() {
  const response = await createServer().fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer coverage-token",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    }),
  );
  const body = await response.text();
  const data = body.split("\n").find((line) => line.startsWith("data:"));
  const { result } = JSON.parse(data ? data.slice(5) : body);
  return new Set(result.tools.map((tool) => tool.name));
}

/** Splits a source file into top-level function declarations. */
function splitTopLevelFunctions(source) {
  const starts = [...source.matchAll(/^(?:export\s+)?(?:async\s+)?function\s+(\w+)/gm)];
  return starts.map((match, index) => ({
    name: match[1],
    body: source.slice(match.index, starts[index + 1]?.index ?? source.length),
  }));
}

/** Maps each `client.<method>` reference to the registered tools that can reach it. */
async function mapMethodsToTools(registeredTools) {
  const helpers = new Map();
  const toolBlocks = [];
  const files = [
    ...(await collectSourceFiles(path.join(ROOT, "src", "tools"))),
    ...(await collectSourceFiles(path.join(ROOT, "src", "utils"))),
  ];
  for (const file of files) {
    for (const fn of splitTopLevelFunctions(await readFile(file, "utf8"))) {
      const blocks = fn.body.split(/\.tool\(\s*\{\s*name:\s*"/).slice(1);
      if (blocks.length === 0) {
        if (!helpers.has(fn.name)) helpers.set(fn.name, []);
        helpers.get(fn.name).push(fn.body);
      }
      for (const block of blocks) {
        toolBlocks.push({ toolName: block.slice(0, block.indexOf('"')), source: block });
      }
    }
  }

  const usage = new Map();
  for (const { toolName, source } of toolBlocks) {
    if (!registeredTools.has(toolName)) continue;
    // Follow helper calls transitively so indirect client calls count, but only for this tool.
    const reachable = [source];
    const visited = new Set();
    for (let i = 0; i < reachable.length; i++) {
      for (const [name, bodies] of helpers) {
        if (visited.has(name) || !new RegExp(`\\b${name}\\(`).test(reachable[i])) continue;
        visited.add(name);
        reachable.push(...bodies);
      }
    }
    for (const text of reachable) {
      for (const match of text.matchAll(/client\.(\w+)\(/g)) {
        if (!usage.has(match[1])) usage.set(match[1], new Set());
        usage.get(match[1]).add(toolName);
      }
    }
  }
  return usage;
}

function printGroup(title, rows) {
  if (rows.length === 0) return;
  console.log(`\n${title} (${rows.length})`);
  for (const row of rows) console.log(`  ${row}`);
}

async function main() {
  // Load the spec before recordClientRoutes swaps out globalThis.fetch.
  const spec = await loadSpec();
  const usage = await mapMethodsToTools(await listRegisteredTools());
  const { recorded, methods } = await recordClientRoutes();
  const specRoutes = listSpecRoutes(spec);

  const covered = [];
  const missingTool = [];
  const clientOnly = [];
  const unknownRoutes = [];
  const stalePending = [];
  const excludedButCovered = [];

  for (const [normalized, route] of specRoutes) {
    const clientMethods = [...(recorded.get(normalized) ?? [])];
    const tools = new Set(MANUAL_COVERAGE[route.key] ?? []);
    for (const method of clientMethods) for (const user of usage.get(method) ?? []) tools.add(user);

    if (route.key in PENDING_API_ROUTES) stalePending.push(route.key);
    if (tools.size > 0) {
      covered.push(route.key);
      if (route.key in EXCLUDED_SPEC_ROUTES) excludedButCovered.push(route.key);
    } else if (clientMethods.length > 0) {
      clientOnly.push(`${route.key}  client: ${clientMethods.join(", ")}`);
    } else if (!(route.key in EXCLUDED_SPEC_ROUTES)) {
      missingTool.push(`${route.key}  [${route.tag}] ${route.operationId || route.summary}`);
    }
  }

  const pendingNormalized = new Map(Object.keys(PENDING_API_ROUTES).map((key) => [normalizeSpecPath(key), key]));
  for (const [normalized, clientMethods] of recorded) {
    if (specRoutes.has(normalized) || pendingNormalized.has(normalized)) continue;
    unknownRoutes.push(`${normalized.replaceAll(PLACEHOLDER, "{…}")}  client: ${[...clientMethods].join(", ")}`);
  }

  const unusedMethods = methods.filter((name) => !usage.has(name));

  console.log(`Notra API coverage: ${covered.length}/${specRoutes.size} spec routes reachable through MCP tools`);
  console.log(
    `Excluded on purpose: ${Object.keys(EXCLUDED_SPEC_ROUTES).length}, pending API routes: ${Object.keys(PENDING_API_ROUTES).length}`,
  );
  printGroup("Spec routes without an MCP tool", missingTool);
  printGroup("Spec routes reached by NotraClient but not by any tool", clientOnly);
  printGroup("NotraClient routes unknown to the spec", unknownRoutes);
  printGroup("NotraClient methods no registered tool reaches", unusedMethods);
  printGroup("PENDING_API_ROUTES entries now in the spec, remove them", stalePending);
  printGroup("EXCLUDED_SPEC_ROUTES entries that already have a tool, remove them", excludedButCovered);

  const failed =
    missingTool.length + clientOnly.length + unknownRoutes.length + stalePending.length + excludedButCovered.length > 0;
  console.log(
    failed
      ? "\nFAIL: MCP tools and API routes are out of sync."
      : "\nOK: every spec route has an MCP tool or a documented exclusion.",
  );
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(2);
});
