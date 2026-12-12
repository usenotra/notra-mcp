import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";

const organization = { id: "workspace-test", slug: "test", name: "Test", logo: null };
const analytics = {
  siteUrl: "sc-domain:example.com",
  unavailable: null,
  range: { startDate: "2026-11-12", endDate: "2026-12-09" },
  comparisonRange: null,
  firstIncompleteDate: null,
  rows: [
    {
      keys: { query: "crm pricing", page: "https://example.com/pricing" },
      clicks: 4,
      impressions: 300,
      ctr: 0.013,
      position: 7.2,
      previous: null,
    },
  ],
  nextStartRow: null,
  comparisonComplete: true,
  organization,
};
const requests = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer((req, res) => {
    requests.push(req.url);
    const found = req.method === "GET" && req.url.includes("/geo/search-console/analytics");
    res
      .writeHead(found ? 200 : 404, { "Content-Type": "application/json" })
      .end(JSON.stringify(found ? analytics : { error: "Not found" }));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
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
      Authorization: "Bearer test-org-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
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

test("query_geo_search_console sends filters as one JSON parameter and dimensions as a list", async () => {
  requests.length = 0;
  const filters = [
    { dimension: "page", operator: "contains", expression: "/blog/" },
    { dimension: "country", expression: "DEU" },
  ];
  const { result } = await rpc("tools/call", {
    name: "query_geo_search_console",
    arguments: { projectId: "proj", dimensions: ["query", "page"], filters, compare: "previous_period" },
  });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.deepEqual(result.structuredContent, analytics);
  const requested = new URL(requests.at(-1), "http://upstream");
  assert.equal(requested.pathname, "/v1/projects/proj/geo/search-console/analytics");
  assert.equal(requested.searchParams.get("dimensions"), "query,page");
  assert.equal(requested.searchParams.get("compare"), "previous_period");
  assert.deepEqual(JSON.parse(requested.searchParams.get("filters")), filters);
});

test("query_geo_search_console leaves filters out when there are none", async () => {
  requests.length = 0;
  for (const filters of [undefined, []]) {
    const { result } = await rpc("tools/call", {
      name: "query_geo_search_console",
      arguments: { projectId: "proj", ...(filters ? { filters } : {}) },
    });
    assert.equal(result.isError, undefined, JSON.stringify(result));
  }
  for (const request of requests) {
    assert.equal(new URL(request, "http://upstream").searchParams.has("filters"), false);
  }
});

test("query_geo_search_console rejects more than five filters before calling the API", async () => {
  requests.length = 0;
  const filter = { dimension: "query", expression: "crm" };
  const { result, error } = await rpc("tools/call", {
    name: "query_geo_search_console",
    arguments: { projectId: "proj", filters: Array.from({ length: 6 }, () => filter) },
  });
  assert.ok(error || result?.isError);
  assert.equal(requests.length, 0);
});

test("declining pages and analytics outputs carry their completeness flags", async () => {
  const { apiOutputSchema } = await import("../build/utils/output-schema.js");
  const declining = {
    siteUrl: "sc-domain:example.com",
    unavailable: null,
    range: null,
    comparisonRange: null,
    totals: null,
    pages: [],
    organization,
  };
  const decliningSchema = apiOutputSchema("listGeoSearchConsoleDecliningPages");
  assert.equal(decliningSchema.safeParse({ ...declining, complete: false }).success, true);
  assert.equal(decliningSchema.safeParse(declining).success, false);

  const analyticsSchema = apiOutputSchema("queryGeoSearchConsoleAnalytics");
  assert.equal(analyticsSchema.safeParse(analytics).success, true);
  const { comparisonComplete: _, ...withoutFlag } = analytics;
  assert.equal(analyticsSchema.safeParse(withoutFlag).success, false);
});
