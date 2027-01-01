import assert from "node:assert/strict";
import { test } from "node:test";

const base = "http://127.0.0.1:1";
process.env.NOTRA_API_BASE = base;
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer();
const organization = { id: "org_1", name: "Acme", slug: "acme co", logo: null, category: null };
const project = {
  id: "proj_1",
  name: "Acme",
  brandSettingsId: "brand_1",
  projectType: "business",
  websiteUrl: "https://example.com",
  createdAt: "2026-12-01T00:00:00.000Z",
};
const MODERN = "2026-07-28";
let id = 0;

const frameworks = ["next", "nuxt", "netlify", "tanstack", "astro", "sveltekit", "reactRouter"];
const perFramework = (prefix) => Object.fromEntries(frameworks.map((name) => [name, `${prefix} ${name}`]));
const setup = {
  ingestUrl: "https://api.usenotra.com/v1/geo/ingest",
  snippet: "snippet next",
  snippets: perFramework("snippet"),
  drainUrls: { vercel: "https://drain/vercel", cloudflare: "https://drain/cloudflare" },
  webKey: "web_public",
  webSnippet: "<script></script>",
  agentPrompts: {
    server: perFramework("prompt"),
    script: "prompt script",
    mcp: { http: "prompt http", stdio: "prompt stdio", mcpUse: "prompt mcp-use" },
    cloudflare: "prompt cloudflare",
  },
  mcpSnippets: { http: "mcp http", stdio: "mcp stdio", mcpUse: "snippet mcp-use" },
  docs: {
    agentSetup: "https://docs/agent-setup",
    overview: "https://docs/overview",
    script: "https://docs/script",
    mcp: "https://docs/mcp",
    serverLogs: "https://docs/server-logs",
    vercel: "https://docs/vercel",
    cloudflare: "https://docs/cloudflare",
    frameworks: perFramework("https://docs"),
  },
  organization,
};

async function rpc(method, params, { version = "2025-06-18", capabilities = {} } = {}) {
  const modern = version >= MODERN;
  const response = await server.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": version,
        ...(modern ? { "Mcp-Method": method, ...(params?.name ? { "Mcp-Name": params.name } : {}) } : {}),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method,
        params: modern
          ? {
              ...params,
              _meta: {
                "io.modelcontextprotocol/protocolVersion": version,
                "io.modelcontextprotocol/clientInfo": { name: "analytics-test", version: "1" },
                "io.modelcontextprotocol/clientCapabilities": capabilities,
              },
            }
          : params,
      }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}

async function call(name, args, options) {
  const { result, error } = await rpc("tools/call", { name, arguments: args }, options);
  assert.equal(error, undefined, JSON.stringify(error));
  return result;
}

function mockApi(t, routes) {
  return t.mock.method(globalThis, "fetch", async (url, init) => {
    const { pathname } = new URL(url);
    const route = routes[`${init?.method ?? "GET"} ${pathname}`];
    assert.ok(route, `unexpected ${init?.method ?? "GET"} ${pathname}`);
    return Response.json(route);
  });
}

test("get_geo_ingest_setup returns every framework, or only the one asked for", async (t) => {
  const fetch = mockApi(t, { "GET /v1/geo/ingest/setup": setup });
  const all = await call("get_geo_ingest_setup", { project_id: "proj_1" });
  assert.equal(all.isError, undefined, all.content?.[0]?.text);
  assert.deepEqual(all.structuredContent, setup);
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get("projectId"), "proj_1");

  const one = await call("get_geo_ingest_setup", { project_id: "proj_1", framework: "astro" });
  assert.equal(one.isError, undefined, one.content?.[0]?.text);
  const content = one.structuredContent;
  assert.deepEqual(content.snippets, { astro: "snippet astro" });
  assert.equal(content.snippet, "snippet astro");
  assert.deepEqual(content.agentPrompts.server, { astro: "prompt astro" });
  assert.deepEqual(content.docs.frameworks, { astro: "https://docs astro" });
  assert.equal(content.agentPrompts.script, "prompt script");
  assert.deepEqual(content.mcpSnippets, setup.mcpSnippets);
  assert.equal(new URL(fetch.mock.calls[1].arguments[0]).searchParams.has("framework"), false);

  const bad = await call("get_geo_ingest_setup", { framework: "rails" });
  assert.equal(bad.isError, true);
});

test("get_geo_tracking_status and add_geo_tracked_domain call the ingest status and tracked-domain routes", async (t) => {
  const status = {
    configured: true,
    projectId: "proj_1",
    trackedHosts: ["acme.com"],
    rejectedHosts: ["acme.dev"],
    web: { detected: true, firstDay: "2026-12-14" },
    agent: { detected: false, lastEventAt: null },
    mcp: { detected: false, lastEventAt: null },
    organization,
  };
  const fetch = mockApi(t, {
    "GET /v1/geo/ingest/status": status,
    "POST /v1/projects/proj_1/geo/traffic/tracked-domains": { domains: ["acme.dev"], organization },
  });
  const read = await call("get_geo_tracking_status", { project_id: "proj_1" });
  assert.deepEqual(read.structuredContent, status);
  assert.equal(new URL(fetch.mock.calls[0].arguments[0]).searchParams.get("projectId"), "proj_1");

  const added = await call("add_geo_tracked_domain", { project_id: "proj_1", host: "acme.dev" });
  assert.deepEqual(added.structuredContent, { domains: ["acme.dev"], organization });
  assert.deepEqual(JSON.parse(fetch.mock.calls[1].arguments[1].body), { host: "acme.dev" });
});

test("create_project passes analyticsOnly and websiteUrl", async (t) => {
  const fetch = mockApi(t, { "POST /v1/projects": { project, organization } });
  const result = await call("create_project", {
    name: "Acme",
    analytics_only: true,
    website_url: "https://acme.com",
  });
  assert.deepEqual(result.structuredContent, { project, organization });
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), {
    name: "Acme",
    analyticsOnly: true,
    websiteUrl: "https://acme.com",
  });
});

const tokenRoutes = { "GET /v1/projects/proj_1": { project, organization } };
const trackingUrl = "https://app.usenotra.com/acme%20co?settings=geo-tracking&project=proj_1";

test("request_geo_tracking_token falls back to the link and CLI command without URL elicitation", async (t) => {
  mockApi(t, tokenRoutes);
  for (const options of [{}, { version: MODERN, capabilities: { elicitation: { form: {} } } }]) {
    const result = await call("request_geo_tracking_token", { project_id: "proj_1", env_file: ".env.local" }, options);
    assert.equal(result.isError, undefined, result.content?.[0]?.text);
    const content = result.structuredContent;
    assert.equal(content.status, "manual");
    assert.equal(content.url, trackingUrl);
    assert.equal(
      content.command,
      "npx -y notra@latest geo traffic token --org 'acme co' --project proj_1 --save-env .env.local",
    );
    assert.equal(content.envName, "NOTRA_GEO_TOKEN");
    assert.match(content.message, /--save-env \.env\.local/);
    assert.match(content.message, /Don't paste the token/);
    assert.doesNotMatch(JSON.stringify(result), /--env-file/);
  }
});

test("create_project rejects analytics fields the API would refuse before calling it", async (t) => {
  const fetch = mockApi(t, {});
  for (const args of [
    { name: "Acme", website_url: "https://acme.com" },
    { name: "Acme", analytics_only: true, start_scan: true },
    { name: "Acme", analytics_only: true, website_url: "https://acme.com", brand_settings_id: "brand_1" },
  ]) {
    const result = await call("create_project", args);
    assert.equal(result.isError, true, JSON.stringify(args));
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test("request_geo_tracking_token only accepts an env file inside the repository", async (t) => {
  const fetch = mockApi(t, tokenRoutes);
  for (const env_file of ["/etc/app.env", "../.env", "config/../../.env", "C:\\app\\.env", "..\\.env"]) {
    const result = await call("request_geo_tracking_token", { project_id: "proj_1", env_file });
    assert.equal(result.isError, true, env_file);
  }
  assert.equal(fetch.mock.callCount(), 0);
  const nested = await call("request_geo_tracking_token", { project_id: "proj_1", env_file: "apps/web/.env.local" });
  assert.match(nested.structuredContent.command, /--save-env apps\/web\/\.env\.local$/);
});

test("request_geo_tracking_token asks a URL-elicitation client to open the Tracking settings", async (t) => {
  mockApi(t, tokenRoutes);
  const options = { version: MODERN, capabilities: { elicitation: { url: {} } } };
  const first = await call("request_geo_tracking_token", { project_id: "proj_1" }, options);
  assert.equal(first.resultType, "input_required", JSON.stringify(first));
  const [[key, request]] = Object.entries(first.inputRequests);
  assert.equal(request.method, "elicitation/create");
  assert.equal(request.params.mode, "url");
  assert.equal(request.params.url, trackingUrl);
  assert.match(request.params.message, /NOTRA_GEO_TOKEN/);

  for (const [action, status] of [
    ["accept", "opened"],
    ["decline", "declined"],
    ["cancel", "declined"],
  ]) {
    const retry = await rpc(
      "tools/call",
      {
        name: "request_geo_tracking_token",
        arguments: { project_id: "proj_1" },
        inputResponses: { [key]: { action } },
      },
      options,
    );
    assert.equal(retry.error, undefined, JSON.stringify(retry.error));
    assert.equal(retry.result.resultType, "complete");
    assert.equal(retry.result._meta["io.modelcontextprotocol/serverInfo"].name, "notra");
    assert.equal(retry.result.structuredContent.status, status, action);
    assert.equal(retry.result.structuredContent.command.endsWith("--save-env .env"), true);
  }
});

test("the setup-analytics prompt, skill and resource share one guide that never asks for the token", async () => {
  const { result: prompts } = await rpc("prompts/list", {});
  assert.ok(prompts.prompts.some((prompt) => prompt.name === "setup-analytics"));
  const { result: prompt } = await rpc("prompts/get", {
    name: "setup-analytics",
    arguments: { website: "https://acme.com" },
  });
  const text = prompt.messages[0].content.text;
  assert.match(text, /for https:\/\/acme\.com/);
  const { result: resource } = await rpc("resources/read", { uri: "notra://geo/analytics-setup" });
  assert.ok(text.endsWith(resource.contents[0].text));
  for (const tool of ["request_geo_tracking_token", "get_geo_tracking_status", "add_geo_tracked_domain"]) {
    assert.match(text, new RegExp(tool));
  }
  assert.match(text, /--save-env/);
  assert.match(text, /list_brand_identities/);
  assert.doesNotMatch(text, /--env-file/);
});

test("project tools round-trip project_type and allow type-only updates", async (t) => {
  const publication = { ...project, projectType: "publication" };
  const business = { ...project, projectType: "business" };
  const fetch = mockApi(t, {
    "POST /v1/projects": { project: publication, organization },
    "GET /v1/projects/proj_1": { project: publication, organization },
    "GET /v1/projects": { projects: [publication], organization },
    "PATCH /v1/projects/proj_1": { project: business, organization },
  });
  const created = await call("create_project", { name: "Acme", project_type: "publication" });
  assert.deepEqual(created.structuredContent.project, publication);
  assert.deepEqual(JSON.parse(fetch.mock.calls[0].arguments[1].body), { name: "Acme", projectType: "publication" });
  assert.deepEqual((await call("get_project", { project_id: project.id })).structuredContent.project, publication);
  assert.deepEqual((await call("list_projects", {})).structuredContent.projects, [publication]);
  const updated = await call("update_project", { project_id: project.id, project_type: "business" });
  assert.deepEqual(updated.structuredContent.project, business);
  assert.deepEqual(JSON.parse(fetch.mock.calls[3].arguments[1].body), { projectType: "business" });
  assert.equal((await call("update_project", { project_id: project.id, project_type: "other" })).isError, true);
  assert.equal(fetch.mock.callCount(), 4);
});
