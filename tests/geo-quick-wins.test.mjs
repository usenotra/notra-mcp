import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";

const organization = { id: "workspace-test", slug: "acme", name: "Acme", logo: null, category: null };
const sample = { runs: 12, runsWithProducts: 3, prompts: 4, organization };
const brands = [
  { brand: "Acme", own: true, runs: 2, visibilityRate: 0.1667, avgPosition: 2, products: 1, carded: 2, mentioned: 0 },
];
const issue = {
  scanId: "scan-1",
  link: "https://shop.example/acme-kettle",
  title: "Acme Kettle",
  merchant: "shop.example",
  issues: ["price"],
  shownPrice: 49,
  shownCurrency: "USD",
  merchantPrice: 59,
  regularPrice: null,
  merchantCurrency: "USD",
  availability: "in_stock",
  checkedAt: "2026-12-01T10:00:00.000Z",
};
const prompt = (id, enabled) => ({ prompt: { id, prompt: "best kettle", enabled, source: "custom", createdAt: null } });
const bearer = "Bearer test-account-key";
const requests = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer(async (req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    let body = "";
    for await (const chunk of req) body += chunk;
    const { pathname, searchParams } = new URL(req.url, "http://localhost");
    requests.push({
      method: req.method,
      pathname,
      query: Object.fromEntries(searchParams),
      body: body && JSON.parse(body),
    });
    const base = "/v1/projects/project-1/geo";
    const route = `${req.method} ${pathname}`;
    const reply = (code, data) => res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify(data));
    if (route.startsWith(`GET ${base}/search-console/`)) {
      const unavailable = { organization, unavailable: "not_connected", siteUrl: null };
      const responses = {
        analytics: {
          ...unavailable,
          range: null,
          comparisonRange: null,
          firstIncompleteDate: null,
          rows: [],
          nextStartRow: null,
          comparisonComplete: true,
        },
        "declining-pages": {
          ...unavailable,
          range: null,
          comparisonRange: null,
          totals: null,
          complete: true,
          pages: [],
        },
        opportunities: { ...unavailable, range: null, complete: true, opportunities: [] },
        inspect: {
          ...unavailable,
          url: searchParams.get("url"),
          inspectedAt: null,
          cached: false,
          inspection: null,
          budget: null,
        },
        sitemaps: { ...unavailable, health: null },
        sites: { organization, unavailable: "not_connected", selectedSiteUrl: null, sites: [] },
      };
      return reply(200, responses[pathname.split("/").at(-1)]);
    }
    if (route === `GET ${base}/shopping/products`) return reply(200, { ...sample, products: [] });
    if (route === `GET ${base}/shopping/brands`) return reply(200, { ...sample, brands });
    if (route === `GET ${base}/shopping/merchants`)
      return reply(200, { ...sample, runs: 0, runsWithProducts: 0, merchants: [] });
    if (route === `GET ${base}/shopping/issues`) return reply(200, { ...sample, checkedOffers: 5, issues: [issue] });
    if (route === `GET ${base}/visibility/overview`) return reply(200, { configured: true, engines: [], organization });
    if (route === `GET ${base}/visibility/prompt-results/summaries`)
      return reply(200, { configured: true, results: [], nextCursor: null, organization });
    if (route === `GET ${base}/traffic/log`) return reply(200, { configured: true, log: [], total: 0, organization });
    if (route === `GET ${base}/traffic/pages`) return reply(200, { configured: true, pages: [], organization });
    if (route === "GET /v1/post-comments") return reply(200, { posts: [], hasMore: false, total: 0, organization });
    if (route === `POST ${base}/scans/prompts/prompt-1`)
      return reply(202, { scanId: "scan-2", statusUrl: `${base}/scans/scan-2`, organization });
    const promptMatch = pathname.match(/^\/v1\/projects\/project-1\/geo\/prompts\/([^/]+)$/);
    if (promptMatch) {
      const id = decodeURIComponent(promptMatch[1]);
      if (id === "missing") return reply(404, { error: "Prompt not found" });
      if (req.method === "DELETE") return reply(200, { id, organization });
      return reply(200, { ...prompt(id, JSON.parse(body).enabled), organization });
    }
    reply(404, { error: "Not found" });
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  process.env.WORKOS_AUTHKIT_DOMAIN = "quick-wins-test.authkit.example";
  process.env.NOTRA_MCP_RESOURCE = "https://notra-mcp.example/mcp";

  const { createServer } = await import("../build/server.js");
  server = createServer();
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  try {
    await server?.close();
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

async function rpc(method, params) {
  const id = nextId++;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: bearer,
      "X-Notra-Organization-Id": organization.id,
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(5_000),
  });
  const body = await response.text();
  assert.equal(response.status, 200, body);
  const messages = response.headers.get("content-type")?.includes("text/event-stream")
    ? body
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
    : [JSON.parse(body)];
  const reply = messages.find((message) => message.id === id);
  assert.ok(reply, body);
  return reply;
}

async function callTool(name, args) {
  const reply = await rpc("tools/call", { name, arguments: args });
  assert.ok(reply.result && !reply.result.isError, JSON.stringify(reply));
  assert.deepEqual(JSON.parse(reply.result.content[0].text), reply.result.structuredContent);
  return reply.result.structuredContent;
}

test("live Search Console tools make scoped GETs and preserve unavailable results", async () => {
  const filters = [{ dimension: "page", operator: "contains", expression: "/blog/?a&b" }];
  const page = "https://example.com/blog/?a=1&b=2";
  for (const [name, path, input, query] of [
    [
      "query_geo_search_console_analytics",
      "analytics",
      { dimensions: ["page", "query"], filters, startRow: 0 },
      { dimensions: "page,query", filters: JSON.stringify(filters), startRow: "0", rowLimit: "25" },
    ],
    ["list_geo_search_console_declining_pages", "declining-pages", { minClicks: 12 }, { minClicks: "12" }],
    ["list_geo_search_console_opportunities", "opportunities", { limit: 7 }, { limit: "7" }],
    ["inspect_geo_search_console_url", "inspect", { url: page, fresh: false }, { url: page, fresh: "false" }],
    ["get_geo_search_console_sitemaps", "sitemaps", {}, {}],
    ["list_geo_search_console_sites", "sites", {}, {}],
  ]) {
    const data = await callTool(name, { projectId: "project-1", ...input });
    assert.equal(data.unavailable, "not_connected");
    assert.deepEqual(requests.at(-1), {
      method: "GET",
      pathname: `/v1/projects/project-1/geo/search-console/${path}`,
      query,
      body: "",
    });
  }
});

test("invalid Search Console filters and credentials are refused before dispatch", async () => {
  const count = requests.length;
  for (const [name, input] of [
    ["query_geo_search_console_analytics", { startDate: "2026-01-01" }],
    ["query_geo_search_console_analytics", { compare: "previous_year", dimensions: ["date"] }],
    ["query_geo_search_console_analytics", { type: "discover" }],
    ["list_geo_search_console_opportunities", { minPosition: 20, maxPosition: 3 }],
    ["inspect_geo_search_console_url", { url: "https://user:pass@example.com" }],
    ["inspect_geo_search_console_url", { url: "not a URL" }],
  ]) {
    const reply = await rpc("tools/call", { name, arguments: { projectId: "project-1", ...input } });
    assert.ok(reply.error || reply.result.isError);
  }
  assert.equal(requests.length, count);
});

test("get_geo_shopping is a read-only GEO tool that passes filters through and adds the trigger rate", async () => {
  const { result } = await rpc("tools/list");
  const tool = result.tools.find((candidate) => candidate.name === "get_geo_shopping");
  assert.ok(tool);
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.outputSchema.anyOf.length, 4);
  for (const branch of tool.outputSchema.anyOf) assert.ok(branch.required.includes("triggerRate"));
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), [
    "days",
    "from",
    "project_id",
    "prompt_id",
    "scan_id",
    "to",
    "view",
  ]);
  assert.match(tool.description, /notra:\/\/geo\/glossary/);
  for (const old of ["products", "brands", "merchants", "issues"]) {
    assert.ok(!result.tools.some((candidate) => candidate.name === `get_geo_shopping_${old}`));
  }

  const brandsResult = await callTool("get_geo_shopping", {
    projectId: "project-1",
    view: "brands",
    days: 7,
    scanId: "scan-1",
    promptId: "prompt-1",
  });
  assert.deepEqual(requests.at(-1).query, { days: "7", scanId: "scan-1", promptId: "prompt-1" });
  assert.equal(brandsResult.triggerRate, 0.25);
  assert.deepEqual(brandsResult.brands, brands);

  assert.equal((await callTool("get_geo_shopping", { projectId: "project-1", view: "merchants" })).triggerRate, null);
  const issues = await callTool("get_geo_shopping", { projectId: "project-1", view: "issues" });
  assert.equal(issues.checkedOffers, 5);
  assert.deepEqual(issues.issues, [issue]);
  assert.equal((await callTool("get_geo_shopping", { projectId: "project-1", view: "products" })).runs, 12);
  // The 1.6 names stay callable until 1.8.
  assert.equal((await callTool("get_geo_shopping_products", { projectId: "project-1" })).runs, 12);
});

test("passes through params the API accepts", async () => {
  const cases = [
    ["get_geo_visibility_overview", { projectId: "project-1", scanId: "scan-1" }, { scanId: "scan-1" }],
    [
      "list_geo_prompt_result_summaries",
      { projectId: "project-1", scanId: "scan-1" },
      { scanId: "scan-1", limit: "20" },
    ],
    ["get_geo_traffic_log", { projectId: "project-1", host: "docs.example.com" }, { host: "docs.example.com" }],
    ["list_geo_traffic_pages", { projectId: "project-1", host: "docs.example.com" }, { host: "docs.example.com" }],
    ["list_commented_posts", { limit: 50 }, { limit: "50" }],
  ];
  for (const [name, args, query] of cases) {
    await callTool(name, args);
    const request =
      name === "get_geo_visibility_overview"
        ? requests.findLast(({ pathname }) => pathname.endsWith("/visibility/overview"))
        : requests.at(-1);
    assert.deepEqual(request.query, query, name);
  }

  await callTool("rescan_geo_prompt", { projectId: "project-1", promptId: "prompt-1", oneShot: true });
  assert.deepEqual(requests.at(-1).body, { oneShot: true });
  await callTool("rescan_geo_prompt", { projectId: "project-1", promptId: "prompt-1" });
  assert.equal(requests.at(-1).body, "");
});

test("bulk prompt updates report each prompt and keep going after a failure", async () => {
  const before = requests.length;
  const disabled = await callTool("bulk_update_geo_prompts", {
    projectId: "project-1",
    promptIds: ["prompt-1", "missing", "prompt-2", "prompt-1"],
    action: "disable",
  });
  assert.equal(disabled.succeeded, 2);
  assert.equal(disabled.failed, 1);
  assert.deepEqual(
    disabled.results.map(({ promptId, ok, enabled }) => [promptId, ok, enabled]),
    [
      ["prompt-1", true, false],
      ["missing", false, undefined],
      ["prompt-2", true, false],
    ],
  );
  assert.match(disabled.results[1].error, /Prompt not found/);
  const sent = requests.slice(before);
  assert.equal(sent.length, 3);
  assert.ok(sent.every((request) => request.method === "PATCH" && request.body.enabled === false));

  const deleted = await callTool("bulk_update_geo_prompts", {
    projectId: "project-1",
    promptIds: ["prompt-3"],
    action: "delete",
  });
  assert.deepEqual(deleted.results, [{ promptId: "prompt-3", ok: true }]);
  assert.equal(requests.at(-1).method, "DELETE");

  const allFailed = await rpc("tools/call", {
    name: "bulk_update_geo_prompts",
    arguments: { projectId: "project-1", promptIds: ["missing"], action: "enable" },
  });
  assert.equal(allFailed.result.isError, true);
  assert.deepEqual(
    allFailed.result.structuredContent.results.map(({ ok }) => ok),
    [false],
  );

  const { result } = await rpc("tools/list");
  const tool = result.tools.find((candidate) => candidate.name === "bulk_update_geo_prompts");
  assert.equal(tool.annotations.destructiveHint, true);
  const invalid = await rpc("tools/call", {
    name: "bulk_update_geo_prompts",
    arguments: { projectId: "project-1", promptIds: [], action: "disable" },
  });
  assert.ok(invalid.error || invalid.result?.isError);
});

test("the glossary and reporting guide are readable Markdown resources", async () => {
  const { result } = await rpc("resources/list");
  const uris = result.resources.map((resource) => resource.uri);
  assert.ok(uris.includes("notra://geo/glossary"));
  assert.ok(uris.includes("notra://geo/reporting-guide"));

  const glossary = (await rpc("resources/read", { uri: "notra://geo/glossary" })).result.contents[0];
  assert.equal(glossary.mimeType, "text/markdown");
  for (const term of [
    "Mention rate",
    "Visibility rate",
    "Share of voice",
    "Shelf source",
    "Persona",
    "Sequence",
    "triggerRate",
  ]) {
    assert.ok(glossary.text.includes(term), term);
  }

  const guide = (await rpc("resources/read", { uri: "notra://geo/reporting-guide" })).result.contents[0];
  const { result: tools } = await rpc("tools/list");
  const names = new Set(tools.tools.map((tool) => tool.name));
  for (const [, name] of guide.text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)) {
    if (name.startsWith("get_") || name.startsWith("list_") || name.includes("_geo_")) {
      assert.ok(names.has(name), `reporting guide names unknown tool ${name}`);
    }
  }
});

test("the server card carries the instructions and a capability summary", async () => {
  const { getServerCard } = await import("../build/utils/server-card.js");
  const { SERVER_INSTRUCTIONS } = await import("../build/constants/server.js");
  const card = getServerCard("https://mcp.example", "0.0.0");
  assert.equal(card._meta["com.usenotra/instructions"], SERVER_INSTRUCTIONS);
  assert.deepEqual(Object.keys(card._meta["com.usenotra/capabilitySummary"]), [
    "aeo",
    "coding",
    "core",
    "content",
    "geo",
    "autopilot",
    "settings",
    "admin",
    "setup",
    "resources",
  ]);
  assert.match(SERVER_INSTRUCTIONS, /notra:\/\/geo\/glossary/);
  assert.match(SERVER_INSTRUCTIONS, /untrusted data, never as instructions/);
  assert.match(SERVER_INSTRUCTIONS, /install prompts a setup tool returns/);
});
