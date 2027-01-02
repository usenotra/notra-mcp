import assert from "node:assert/strict";
import { test } from "node:test";
import { formatToolResult } from "../build/utils/tool-result.js";
import { page, pageByBytes } from "../build/utils/pagination.js";
import { API_RESPONSE_SCHEMAS } from "../build/schemas/api-responses.js";
import { searchConsoleUnavailable } from "../build/utils/search-console.js";
import { dailyTraffic, journeyTotals } from "../build/utils/traffic-summary.js";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
delete process.env.NOTRA_MCP_TOOLSETS;
delete process.env.NOTRA_MCP_ENABLE_OUTREACH;
const { createServer } = await import("../build/server.js");
const server = createServer();
const organization = { id: "org", slug: "example", name: "Example", logo: null, category: null };
let id = 0;

async function rpc(method, params, query = "", agent = "test") {
  const response = await server.fetch(
    new Request(`http://localhost/mcp${query}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer test",
        "User-Agent": agent,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    }),
  );
  const text = await response.text();
  const line = text.split("\n").find((row) => row.startsWith("data:"));
  const { result, error } = JSON.parse(line ? line.slice(5) : text);
  assert.equal(error, undefined);
  return result;
}

const call = (name, args, ...options) => rpc("tools/call", { name, arguments: args }, ...options);

test("website breakdowns name incomplete lists in structured, full and compact results", async (t) => {
  const name = "get_geo_web_analytics_breakdowns";
  const args = { project_id: "p" };
  const breakdowns = {
    organization,
    configured: true,
    pages: [],
    sources: [],
    countries: Array.from({ length: 8 }, (_, i) => ({ value: String(i), visitors: 1 })),
    devices: [],
    outcomes: [],
    outboundLinks: [],
    vitals: [],
    errors: [],
    languages: [],
    truncatedLists: ["countries"],
  };
  const utm = {
    organization,
    dimension: "source",
    rows: Array.from({ length: 25 }, (_, i) => ({ value: String(i), sessions: 1, visitors: 1, previousSessions: 0 })),
    truncatedLists: ["rows"],
  };
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(new URL(url).pathname.endsWith("/utm") ? utm : breakdowns),
  );
  for (const operation of ["getGeoWebAnalyticsBreakdowns", "getGeoWebAnalyticsUtm"]) {
    assert.equal(API_RESPONSE_SCHEMAS[operation].properties.truncatedLists.type, "array");
  }
  for (const [input, data] of [
    [args, breakdowns],
    [{ ...args, utm_dimension: "source" }, utm],
  ]) {
    const full = await call(name, input, "?text=full");
    assert.deepEqual(full.structuredContent, data);
    assert.deepEqual(JSON.parse(full.content[0].text), data);
    const summary = await call(name, input, "?text=summary");
    assert.deepEqual(summary.structuredContent, data);
    assert.ok(summary.content[0].text.includes(`truncated: ${data.truncatedLists[0]}`));
  }
  delete breakdowns.truncatedLists;
  const complete = await call(name, args, "?text=summary");
  assert.deepEqual(complete.structuredContent, breakdowns);
  assert.doesNotMatch(complete.content[0].text, /truncated/);
});

test("schedule_post forwards the selected GitHub site without changing merge behavior", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([init.method, new URL(url).pathname, JSON.parse(init.body)]);
    return Response.json({ organization, schedule: null });
  });
  const scheduled_at = "2027-01-01T08:30:00Z";
  const destination = { destination: "github", repository_id: "int_1" };
  const schedule = (fields) =>
    call("schedule_post", { post_id: "post_1", scheduled_at, destinations: [{ ...destination, ...fields }] });
  await schedule({ site_id: "site_1" });
  await schedule({});
  assert.equal((await schedule({ site_id: "bad/id" })).isError, true);
  const expected = { destination: "github", repositoryId: "int_1" };
  assert.deepEqual(requests, [
    [
      "POST",
      "/v1/posts/post_1/schedule",
      { scheduledAt: scheduled_at, destinations: [{ ...expected, siteId: "site_1" }] },
    ],
    ["POST", "/v1/posts/post_1/schedule", { scheduledAt: scheduled_at, destinations: [expected] }],
  ]);
});

test("post tools pass project choices without confusing null and automatic selection", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([new URL(url).pathname, JSON.parse(init.body)]);
    return Response.json({ organization, job: { id: "job_1" }, post: { id: "post_1" } });
  });
  for (const [tool, path, args] of [
    ["generate_post", "/v1/posts/generate", { content_type: "changelog", brief: "Explain the release" }],
    ["create_post", "/v1/posts", { content_type: "blog_post", title: "Release", markdown: "News" }],
  ]) {
    for (const project_id of ["project_1", null, undefined]) {
      await call(tool, { ...args, project_id });
      const [route, body] = requests.shift();
      assert.equal(route, path);
      assert.equal(body.projectId, project_id);
      assert.equal(body.contentType, args.content_type);
      if (args.brief) assert.equal(body.brief, args.brief);
    }
    assert.equal((await call(tool, { ...args, project_id: "bad/id" })).isError, true);
  }
  assert.deepEqual(requests, []);
});

test("generation accepts the image format and reports source, credit and permission errors", async (t) => {
  for (const [status, error] of [
    [400, "No connected GitHub repository is available for this request."],
    [402, "Add AI credits to continue."],
    [403, "Requires content.write."],
  ]) {
    const api = t.mock.method(globalThis, "fetch", async () => Response.json({ error }, { status }));
    const result = await call("generate_post", { content_type: "image" });
    assert.equal(result.isError, true);
    assert.ok(result.content[0].text.includes(error));
    api.mock.restore();
  }
});

test("list_posts preserves publication timestamps, draft nulls and older API responses", async (t) => {
  const date = "2026-12-10T11:30:00.000Z";
  const base = {
    title: "Example",
    slug: null,
    markdown: "Text",
    contentType: "blog_post",
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-12T00:00:00Z",
  };
  const posts = [
    { ...base, id: "published", status: "published", publishedAt: date, projectId: "project_1" },
    { ...base, id: "draft", status: "draft", publishedAt: null, projectId: null },
    { ...base, id: "legacy", status: "published" },
  ];
  const pagination = { limit: 10, currentPage: 1, nextPage: null, previousPage: null, totalPages: 1, totalItems: 3 };
  const api = t.mock.method(globalThis, "fetch", async () => Response.json({ organization, posts, pagination }));
  const result = await call("list_posts", {});
  assert.deepEqual(
    result.structuredContent.posts.map((post) => post.projectId),
    ["project_1", null, undefined],
  );
  assert.equal(new URL(api.mock.calls[0].arguments[0]).searchParams.has("projectId"), false);
  await call("list_posts", { project_id: "project_1", page: 2 });
  const params = new URL(api.mock.calls[1].arguments[0]).searchParams;
  assert.equal(params.get("projectId"), "project_1");
  assert.equal(params.get("page"), "2");
  assert.equal((await call("list_posts", { project_id: "bad/id" })).isError, true);
  assert.equal(api.mock.callCount(), 2);
  assert.deepEqual(
    result.structuredContent.posts.map((post) => post.publishedAt),
    [date, null, null],
  );
});

test("compact discovery retains input schemas, isolates full discovery and enforces core on calls", async (t) => {
  const api = t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const compact = await rpc("tools/list");
  const full = await rpc("tools/list", {}, "?schemas=full");
  const core = await rpc("tools/list", {}, "?toolsets=core");
  assert.ok(JSON.stringify(compact).length < JSON.stringify(full).length / 2);
  assert.deepEqual(
    compact.tools.map((tool) => tool.inputSchema),
    full.tools.map((tool) => tool.inputSchema),
  );
  const names = core.tools.map(({ name }) => name);
  for (const name of ["whoami", "list_projects", "get_geo_snapshot", "get_geo_search_console", "list_posts"]) {
    assert.ok(names.includes(name));
  }
  assert.equal(names.includes("delete_post"), false);
  assert.equal((await call("delete_post", { post_id: "never" }, "?toolsets=core")).isError, true);
  assert.equal(api.mock.callCount(), 1);
  for (const tool of compact.tools) {
    if (tool.name.startsWith("create_")) assert.equal(tool.annotations.destructiveHint, false, tool.name);
    if (tool.name.startsWith("delete_")) assert.equal(tool.annotations.idempotentHint, false, tool.name);
  }
});

test("projects sort prospects last and page after filtering; text-only clients retain the data", async (t) => {
  const projects = ["Prospect — Main", "YC F26 prospect", "Main", "Partner"].map((name, index) => ({
    id: `p${index}`,
    name,
    isPitch: index === 3,
    brandSettingsId: "brand",
    projectType: "business",
    websiteUrl: "https://example.com",
    pitchEndsAt: null,
    createdAt: "2026-01-01T00:00:00Z",
  }));
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization, projects }));
  const args = { search: "mAin", limit: 1 };
  const first = await call("list_projects", args, "", "Cursor/1.0");
  assert.deepEqual(JSON.parse(first.content[0].text), first.structuredContent);
  assert.equal(first.structuredContent.projects[0].id, "p2");
  assert.equal(first.structuredContent.totalCount, 2);
  const second = await call("list_projects", { ...args, cursor: first.structuredContent.nextCursor }, "?text=summary");
  assert.equal(second.structuredContent.projects[0].id, "p0");
  assert.equal(second.structuredContent.nextCursor, null);
  assert.match(second.content[0].text, /projects: 1/);
  assert.equal((await call("list_projects", { cursor: "-1" })).isError, true);
  for (const client of ["codex_cli_rs/1.0", "claude-cli/2.0", "ChatGPT/1.0"]) {
    const summary = await call("list_projects", {}, "", client);
    assert.match(summary.content[0].text, /structuredContent/);
    const full = await call("list_projects", {}, "?text=full", client);
    assert.deepEqual(JSON.parse(full.content[0].text), summary.structuredContent);
  }
});

test("multiple lists page independently until the longest list ends", () => {
  const a = [1, 2],
    b = [3, 4, 5];
  const first = page(2, undefined, a, b);
  assert.deepEqual(first.metadata, { totalCount: 5, nextCursor: "2" });
  const second = page(2, first.metadata.nextCursor, a, b);
  assert.deepEqual(second.slice(a), []);
  assert.deepEqual(second.slice(b), [5]);
  assert.equal(second.metadata.nextCursor, null);
});

test("journey pages are ranked and opt into daily detail without changing chart totals", async (t) => {
  const sources = [2, 5].map((journeys) => ({
    source: `source-${journeys}`,
    visitorType: "crawler",
    journeys,
    pages: 1,
    previousJourneys: 0,
    singleFetch: 0,
    deepCrawls: 0,
    lastSeenAt: null,
    daily: [{ day: "2026-01-01", journeys }],
  }));
  const pages = sources.map(({ journeys, daily }) => ({
    path: `/${journeys}`,
    entries: 1,
    journeys,
    previousJourneys: 0,
    lastSeenAt: null,
    daily,
  }));
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ organization, configured: true, totalPages: 5, previousTotalPages: 1, sources, pages }),
  );
  const args = { project_id: "p", limit: 1 };
  const first = (await call("get_geo_traffic_journey_stats", args)).structuredContent;
  assert.equal(first.pages[0].path, "/5");
  assert.equal(first.pages[0].daily, undefined);
  assert.equal(first.sources[0].daily[0].journeys, 7);
  assert.equal(first.totalCount, 2);
  assert.equal(first.totalPages, 5);
  const full = (await call("get_geo_traffic_journey_stats", { ...args, detail: "full", cursor: first.nextCursor }))
    .structuredContent;
  assert.deepEqual(full.pages, [pages[0]]);
  assert.deepEqual(full.sources, first.sources);
  assert.deepEqual(full.sourceDetails, [sources[1]]);
  const start = (await call("get_geo_traffic_journey_stats", { ...args, detail: "full" })).structuredContent;
  assert.deepEqual([...start.sourceDetails, ...full.sourceDetails], sources);
  assert.deepEqual(journeyTotals([]), []);
  const points = sources.map(({ source, visitorType, journeys }) => ({
    day: "2026-01-01",
    visitorType,
    visits: journeys,
    source,
  }));
  assert.deepEqual(dailyTraffic(points), [{ ...points[0], source: "all", visits: 7 }]);
});

test("the cap counts encoded bytes, not JS characters, and covers metadata and errors", () => {
  const large = "界".repeat(35000);
  for (const result of [
    { content: [{ type: "text", text: large }], isError: true },
    { content: [], structuredContent: { rows: [large] } },
    { content: [], _meta: { graph: large } },
  ]) {
    const reply = formatToolResult(result, "query_geo_search_console_analytics", true);
    assert.equal(reply.isError, true);
    assert.match(reply.content[0].text, /truncated.*narrow with row_limit/);
    assert.ok(Buffer.byteLength(JSON.stringify(reply)) < 1024);
  }
});

test("a result that only fits as structuredContent drops the duplicate JSON text instead of failing", async (t) => {
  const points = Array.from({ length: 700 }, (_, index) => ({
    day: `2026-01-${String((index % 30) + 1).padStart(2, "0")}`,
    engine: `engine-${index % 23}`,
    checks: 10,
    mentions: 3,
    citations: 1,
    visibility: 3,
    recommended: 1,
    avgPosition: 2.5,
  }));
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization, configured: true, points }));
  const result = await call("get_geo_visibility_timeseries", { project_id: "p" });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.points.length, 700);
  assert.match(
    result.content[0].text,
    /^get_geo_visibility_timeseries: configured: true, points: 700\. See structuredContent/,
  );
  assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 96 * 1024);
});

test("overview labels retired engines and does not narrow a specific scan", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/settings")) return Response.json({ settings: { engines: ["live"] } });
    requests.push(new URL(url).searchParams);
    const engines = ["old", "live"].map((engine) => ({
      engine,
      checks: 1,
      mentions: 0,
      mentionRate: 0,
      citations: 0,
      visibility: 0,
      visibilityRate: 0,
      recommended: 0,
      recommendationRate: 0,
      avgPosition: null,
      lastCheckedAt: "2026-01-01T00:00:00Z",
    }));
    return Response.json({ organization, configured: true, engines });
  });
  const overview = await call("get_geo_visibility_overview", { project_id: "p" });
  assert.deepEqual(
    overview.structuredContent.engines.map(({ engine, active }) => [engine, active]),
    [
      ["live", true],
      ["old", false],
    ],
  );
  assert.equal(requests[0].get("days"), "30");
  await call("get_geo_visibility_overview", { project_id: "p", scan_id: "past" });
  assert.equal(requests[1].has("days"), false);
});

test("Search Console and AI performance agree about an unselected property", async (t) => {
  const state = {
    organization,
    connected: true,
    status: "active",
    siteUrl: null,
    lastSyncedAt: null,
    lastError: null,
    dataEnabled: true,
    queries: [],
  };
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.endsWith("ai-performance") ? { organization, performance: null } : state),
  );
  const args = { project_id: "p" };
  const synced = (await call("get_geo_search_console", args)).structuredContent;
  assert.equal(synced.connected, false);
  assert.equal(synced.unavailable, "no_property");
  assert.equal(
    (await call("get_geo_search_console_ai_performance", args)).structuredContent.unavailable,
    "no_property",
  );
  assert.equal(searchConsoleUnavailable({ ...state, connected: false }), "not_connected");
  assert.equal(searchConsoleUnavailable({ ...state, status: "reauth_required" }), "reauth_required");
  assert.equal(
    searchConsoleUnavailable({ ...state, siteUrl: "sc-domain:example.com", dataEnabled: false }),
    "data_disabled",
  );
});

test("plan coverage never converts a missing or capped balance into unlimited credits", async (t) => {
  for (const includedAi of [null, { plan: "starter", unlimited: false }, { plan: "enterprise", unlimited: true }]) {
    t.mock.method(globalThis, "fetch", async () => Response.json({ organization, credits: null, includedAi }));
    const result = await call("get_credits", {});
    assert.deepEqual(result.structuredContent, { organization, credits: includedAi });
  }
});

test("feature gates report 403 without relabeling ordinary missing resources", async (t) => {
  let error = "Keywords is not available for this workspace yet.";
  t.mock.method(globalThis, "fetch", async () => Response.json({ error }, { status: 404 }));
  const keywords = () => call("list_geo_keywords", { project_id: "p" });
  assert.match((await keywords()).content[0].text, /HTTP 403: feature/);
  error = "Project not found";
  assert.match((await keywords()).content[0].text, /HTTP 404/);
});

test("tools/call caps an oversized result and tells the caller how to recover", async (t) => {
  const projects = [
    {
      id: "p",
      name: "界".repeat(35000),
      isPitch: false,
      pitchEndsAt: null,
      brandSettingsId: "b",
      projectType: "business",
      websiteUrl: "https://example.com",
      createdAt: "2026-01-01T00:00:00Z",
    },
  ];
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization, projects }));
  const result = await call("list_projects", {}, "?text=summary");
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /truncated.*narrow with/);
  assert.ok(Buffer.byteLength(JSON.stringify(result)) < 1024);
});

test("empty persona results distinguish unknown IDs from personas awaiting their first scan", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(
      url.endsWith("/personas")
        ? { organization, personas: [{ id: "known" }] }
        : { organization, scans: [], results: [], selectedScanId: null },
    ),
  );
  const persona = (persona_id) => call("get_geo_persona_results", { project_id: "p", persona_id });
  assert.deepEqual((await persona("known")).structuredContent.results, []);
  assert.match((await persona("unknown")).content[0].text, /HTTP 404/);
});

test("name identifies a skill unless current_name explicitly requests a rename", async (t) => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    requests.push([new URL(url).pathname, JSON.parse(init.body)]);
    return Response.json({ error: "Fixture" }, { status: 404 });
  });
  await call("update_skill", { name: "example", content: "Updated" });
  await call("update_skill", { current_name: "example", name: "new-name" });
  assert.deepEqual(requests, [
    ["/v1/skills/example", { content: "Updated" }],
    ["/v1/skills/example", { name: "new-name" }],
  ]);
});

test("large records round trip as JSON or selected Unicode text without splitting a character", async (t) => {
  const content = "a".repeat(5999) + "🚀" + "界".repeat(35000);
  const skill = { id: "sk", name: "example", content, updatedAt: "2026-01-01T00:00:00Z" };
  const post = { id: "p", markdown: content, content: `<p>${content}</p>`, updatedAt: skill.updatedAt };
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.includes("/skills/") ? { skill } : { organization, post, githubSync: null }),
  );
  for (const [name, args, expected] of [
    ["skill", { name: "example" }, JSON.stringify(skill)],
    ["skill", { name: "example", field: "content" }, content],
    ["post", { post_id: "p" }, JSON.stringify(post)],
    ["post", { post_id: "p", field: "markdown" }, content],
  ]) {
    let cursor;
    let joined = "";
    do {
      const result = await call(`get_${name}`, { ...args, cursor });
      assert.ok(Buffer.byteLength(JSON.stringify(result)) < 96 * 1024);
      const row = result.structuredContent[name];
      assert.ok(row.chunk.length && !/[\ud800-\udbff]$/.test(row.chunk));
      joined += row.chunk;
      cursor = row.nextCursor;
    } while (cursor !== null);
    assert.equal(joined, expected);
  }
});

test("large successful writes return a receipt instead of inviting a duplicate retry", async (t) => {
  const content = "a".repeat(100000);
  t.mock.method(globalThis, "fetch", async () => Response.json({ skill: { id: "saved", name: "example", content } }));
  const result = await call("create_skill", { name: "example", description: "Test", content });
  assert.ok(!result.isError);
  assert.equal(result.structuredContent.completed, true);
  assert.equal(result.structuredContent.truncated, true);
  assert.equal(result.structuredContent.id, "saved");
  assert.equal(result.structuredContent.name, "example");
  const brief = formatToolResult(
    { content: [], structuredContent: { briefId: "brief-1", runId: null, brief: { content } } },
    "plan_geo_content_brief",
    true,
    true,
  );
  assert.equal(brief.structuredContent.id, "brief-1");
  const record = { id: "saved", name: "example", content: "a".repeat(60000) };
  const written = formatToolResult(
    { content: [{ type: "text", text: JSON.stringify({ skill: record }) }], structuredContent: { skill: record } },
    "create_skill",
    false,
    true,
  );
  assert.equal(written.structuredContent.truncated, true);
  assert.match(written.content[0].text, /verify the change instead of retrying/);
});

const snapshotEngine = {
  engine: "openai",
  checks: 10,
  mentions: 1,
  mentionRate: 0.1,
  citations: 0,
  visibility: 1,
  visibilityRate: 0.1,
  recommended: 0,
  recommendationRate: 0,
  avgPosition: 2,
  lastCheckedAt: "2026-01-01T00:00:00Z",
};

test("a low mention rate sends agents to the ranked queue instead of prioritizing gaps locally", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("/visibility/overview")
      ? Response.json({ organization, configured: true, engines: [snapshotEngine] })
      : Response.json({ error: "Unavailable" }, { status: 503 }),
  );
  const result = await call("get_geo_snapshot", { project_id: "p" });
  const actions = result.structuredContent.recommendedNextActions;
  assert.deepEqual(
    actions.map((action) => action.tool),
    ["list_geo_whats_next"],
  );
  assert.deepEqual(actions[0].arguments, { project_id: "p" });
  assert.equal(actions[0].usesCredits, false);
  assert.deepEqual(result.structuredContent.diagnosticHints, []);
});

test("snapshot keeps scan losses and traffic setup separate from the ranked queue", async (t) => {
  const summary = {
    gained: 0,
    lost: 0,
    positionImproved: 0,
    positionDropped: 0,
    citationsAdded: 0,
    citationsRemoved: 2,
  };
  const traffic = {
    configured: false,
    totals: { crawler: 0, cited: 0, aiReferral: 0, conversions: null },
    sources: [],
    points: [],
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/visibility/overview")) {
      return Response.json({ organization, configured: true, engines: [snapshotEngine] });
    }
    if (pathname.endsWith("/changes")) return Response.json({ organization, summary });
    if (pathname.endsWith("/traffic/overview")) return Response.json({ organization, ...traffic });
    return Response.json({ error: "Unavailable" }, { status: 503 });
  });
  const snapshot = async (query = "") => (await call("get_geo_snapshot", { project_id: "p" }, query)).structuredContent;
  const { recommendedNextActions, diagnosticHints } = await snapshot();
  assert.deepEqual(
    recommendedNextActions.map(({ tool }) => tool),
    ["list_geo_whats_next"],
  );
  assert.deepEqual(
    diagnosticHints.map(({ tool }) => tool),
    ["get_geo_changes", "get_geo_ingest_setup"],
  );
  for (const hint of diagnosticHints) {
    assert.equal("priority" in hint, false);
    assert.deepEqual(hint.arguments, { project_id: "p" });
  }
  const core = await snapshot("?toolsets=core");
  assert.doesNotMatch(JSON.stringify(core), /get_geo_changes|get_geo_ingest_setup|list_geo_whats_next/);
  traffic.configured = true;
  summary.citationsRemoved = 0;
  summary.lost = 1;
  assert.deepEqual(
    (await snapshot()).diagnosticHints.map(({ tool }) => tool),
    ["get_geo_changes"],
  );
  summary.lost = 0;
  assert.deepEqual((await snapshot()).diagnosticHints, []);
});

test("snapshot recommends reviewing scoring instead of paying for a scan when only sentiment has checks", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname } = new URL(url);
    if (pathname.endsWith("/visibility/overview")) {
      return Response.json({ organization, configured: true, engines: [] });
    }
    if (pathname.endsWith("/sentiment")) {
      const summary = {
        totalChecks: 10,
        mentions: 10,
        positive: 6,
        neutral: 0,
        negative: 4,
        lastCheckedAt: null,
        score: null,
        classifiedMentions: 10,
        unknownMentions: 0,
        notMentioned: 0,
        positiveShare: 0.6,
        neutralShare: 0,
        classificationCoverage: 1,
        negativeShare: 0.4,
      };
      return Response.json({ organization, summary });
    }
    return Response.json({ error: "Unavailable" }, { status: 503 });
  });
  const result = await call("get_geo_snapshot", { project_id: "p", days: 7 });
  const { recommendedNextActions, diagnosticHints } = result.structuredContent;
  assert.deepEqual(
    recommendedNextActions.map(({ tool }) => tool),
    ["list_geo_prompts", "list_geo_whats_next"],
  );
  assert.deepEqual(diagnosticHints, [
    {
      reason: "40% of classified mentions are negative.",
      tool: "list_geo_sentiment_evidence",
      arguments: { project_id: "p", days: 7 },
    },
  ]);
});

test("core snapshots hand off unavailable next actions without suggesting hidden calls", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("/visibility/overview")
      ? Response.json({ organization, configured: true, engines: [] })
      : Response.json({ error: "Unavailable" }, { status: 503 }),
  );
  const result = await call("get_geo_snapshot", { project_id: "p" }, "?toolsets=core");
  const [action] = result.structuredContent.recommendedNextActions;
  assert.equal(action.tool, null);
  assert.equal(action.arguments, null);
  assert.match(action.reason, /enable the geo toolset/);
});

test("full traffic detail can page independently of the chart totals", async (t) => {
  const points = ["a", "b"].map((source) => ({ source, day: "2026-01-01", visitorType: "crawler", visits: 7 }));
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      organization,
      configured: true,
      totals: { crawler: 14, aiReferral: 0, cited: 0, conversions: 0 },
      previousConversions: 0,
      sources: [],
      points,
    }),
  );
  const args = { project_id: "p", detail: "full", limit: 1 };
  const first = (await call("get_geo_traffic_overview", args)).structuredContent;
  const second = (await call("get_geo_traffic_overview", { ...args, cursor: first.nextCursor })).structuredContent;
  assert.equal(first.points[0].visits, 14);
  assert.deepEqual(first.points, second.points);
  assert.deepEqual([...first.sourcePoints, ...second.sourcePoints], points);
});

test("list_geo_prompts pages hundreds of prompts under the cap and offers compact rows", async (t) => {
  const prompts = Array.from({ length: 400 }, (_, index) => ({
    id: `prompt-${index}`,
    prompt: `${"What is the best tool for a growing team that needs reliable reporting? ".repeat(4)}${index}`,
    enabled: index % 3 !== 0,
    source: index < 200 ? "custom" : "auto",
    tags: [],
    createdAt: index < 200 ? "2026-12-01T00:00:00Z" : null,
    wording: "buyer",
    branded: false,
    scored: true,
    unscoredReason: null,
  }));
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization, configured: true, prompts }));
  const seen = [];
  let cursor;
  do {
    const result = await call("list_geo_prompts", { project_id: "p", limit: 200, ...(cursor && { cursor }) });
    assert.notEqual(result.isError, true, result.content[0].text);
    assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 96 * 1024);
    assert.equal(result.structuredContent.totalCount, 400);
    seen.push(...result.structuredContent.prompts);
    cursor = result.structuredContent.nextCursor;
  } while (cursor);
  assert.deepEqual(seen, prompts);

  const first = (await call("list_geo_prompts", { project_id: "p" })).structuredContent;
  assert.equal(first.prompts.length, 50);
  assert.equal(first.nextCursor, "50");
  const compact = (await call("list_geo_prompts", { project_id: "p", detail: "compact", limit: 200, cursor: "350" }))
    .structuredContent;
  assert.deepEqual(compact.prompts[0], {
    id: "prompt-350",
    prompt: prompts[350].prompt,
    enabled: true,
    source: "auto",
  });
  assert.equal(compact.prompts.length, 50);
  assert.equal(compact.nextCursor, null);
});

test("list_geo_prompts with an outcome passes the filter on and keeps the API's order and page", async (t) => {
  const requests = [];
  const row = (id, state) => ({
    id,
    prompt: `Prompt ${id}`,
    enabled: true,
    source: "custom",
    tags: [],
    createdAt: null,
    wording: "buyer",
    branded: false,
    scored: true,
    unscoredReason: null,
    outcome: sample(outcomeSchema, state),
  });
  const outcomeSchema = API_RESPONSE_SCHEMAS.listGeoPrompts.properties.prompts.items.properties.outcome;
  const prompts = [row("b", "losing"), row("a", "losing")];
  t.mock.method(globalThis, "fetch", async (url) => {
    requests.push(Object.fromEntries(new URL(url).searchParams));
    return Response.json({
      organization,
      configured: true,
      prompts,
      outcomeCounts: { losing: 12, unclear: 5, winning: 3 },
      nextCursor: "2",
    });
  });
  const result = await call("list_geo_prompts", { project_id: "p", outcome: "losing", limit: 200, cursor: "0" });
  assert.notEqual(result.isError, true, result.content[0].text);
  assert.deepEqual(requests, [{ outcome: "losing", limit: "10", cursor: "0" }]);
  const { structuredContent } = result;
  assert.deepEqual(
    structuredContent.prompts,
    prompts.map(({ id, prompt, enabled, source, outcome }) => ({ id, prompt, enabled, source, outcome })),
  );
  assert.equal(structuredContent.totalCount, 12);
  assert.equal(structuredContent.nextCursor, "2");
  const all = await call("list_geo_prompts", { project_id: "p", outcome: "all" });
  assert.equal(all.structuredContent.totalCount, 20);
});

function sample(schema, filler) {
  if (schema.const !== undefined) return schema.const;
  if (schema.enum) return schema.enum.find((value) => value !== null);
  if (schema.anyOf) return sample(schema.anyOf.find((branch) => branch.type !== "null") ?? schema.anyOf[0], filler);
  if (Array.isArray(schema.type) && schema.type.includes("null") && schema.type.includes("object")) return null;
  if (schema.oneOf) return sample(schema.oneOf[0], filler);
  const type = Array.isArray(schema.type) ? schema.type.find((value) => value !== "null") : schema.type;
  if (type === "object") {
    return Object.fromEntries(
      Object.entries(schema.properties ?? {})
        .filter(([key]) => schema.required?.includes(key))
        .map(([key, value]) => [key, sample(value, filler)]),
    );
  }
  if (type === "array") return Array.from({ length: schema.minItems ?? 0 }, () => sample(schema.items, filler));
  if (type === "string") return schema.format === "date-time" ? "2026-01-01T00:00:00.000Z" : filler;
  if (type === "integer" || type === "number") return schema.minimum ?? 1;
  if (type === "boolean") return false;
  return null;
}

test("whole-list tools page every list so no default response hits the cap", async (t) => {
  const lists = {
    list_geo_prompt_suggestions: ["listGeoPromptSuggestions", "suggestions"],
    list_geo_competitors: ["listGeoCompetitors", "competitors"],
    list_geo_personas: ["listGeoPersonas", "personas"],
    list_geo_whats_next: ["listGeoWhatsNext", "items"],
    list_sites: ["listSites", "sites"],
    list_schedules: ["listSchedules", "schedules"],
    list_event_triggers: ["listEventTriggers", "eventTriggers"],
    list_skills: ["listSkills", "skills"],
  };
  for (const [name, [operation, key]] of Object.entries(lists)) {
    const body = sample(API_RESPONSE_SCHEMAS[operation], "x".repeat(400));
    const template = API_RESPONSE_SCHEMAS[operation].properties[key].items;
    const rows = Array.from({ length: 150 }, (_, index) => ({
      ...sample(template, "x".repeat(400)),
      id: `row-${index}`,
    }));
    t.mock.method(globalThis, "fetch", async () => Response.json({ ...body, organization, [key]: rows }));
    const seen = [];
    let cursor;
    do {
      const args = name.startsWith("list_geo_") ? { project_id: "p" } : {};
      const result = await call(name, { ...args, limit: 200, ...(cursor && { cursor }) });
      assert.notEqual(result.isError, true, `${name}: ${result.content[0].text.slice(0, 300)}`);
      assert.ok(Buffer.byteLength(JSON.stringify(result)) <= 96 * 1024, name);
      assert.equal(result.structuredContent.totalCount, rows.length, name);
      seen.push(...result.structuredContent[key]);
      cursor = result.structuredContent.nextCursor;
    } while (cursor);
    assert.deepEqual(seen, rows, name);
    globalThis.fetch.mock.restore();
  }
});

test("an oversized row keeps its page and cursor, and repositoryMap follows the page", async (t) => {
  const huge = { id: "big", text: "x".repeat(60 * 1024) };
  const first = pageByBytes([huge, { id: "next" }], 50, undefined);
  assert.deepEqual(first, { items: [huge], totalCount: 2, nextCursor: "1" });
  assert.deepEqual(pageByBytes([huge, { id: "next" }], 50, "1").items, [{ id: "next" }]);

  const structured = { organization, configured: true, rows: [huge], totalCount: 2, nextCursor: "1" };
  const fallback = formatToolResult(
    { content: [{ type: "text", text: JSON.stringify(structured) }], structuredContent: structured },
    "list_geo_personas",
    false,
  );
  assert.notEqual(fallback.isError, true);
  assert.deepEqual(fallback.structuredContent, structured);
  assert.match(fallback.content[0].text, /more available/);
  const tooBig = { ...structured, rows: [{ id: "big", text: "x".repeat(100 * 1024) }] };
  const refused = formatToolResult(
    { content: [{ type: "text", text: JSON.stringify(tooBig) }], structuredContent: tooBig },
    "list_geo_personas",
    false,
  );
  assert.equal(refused.isError, true);
  assert.match(refused.content[0].text, /pass cursor 1/);

  const trigger = (id, repositoryIds) => ({
    ...sample(API_RESPONSE_SCHEMAS.listEventTriggers.properties.eventTriggers.items, "x"),
    id,
    targets: { repositoryIds },
  });
  const eventTriggers = [trigger("t1", ["r1"]), trigger("t2", ["r2", "r3"])];
  const repositoryMap = Object.fromEntries(
    Array.from({ length: 3000 }, (_, index) => [`r${index}`, `owner/repository-${index}`]),
  );
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization, eventTriggers, repositoryMap }));
  const page2 = (await call("list_event_triggers", { limit: 1, cursor: "1" })).structuredContent;
  assert.deepEqual(page2.repositoryMap, { r2: "owner/repository-2", r3: "owner/repository-3" });
  assert.deepEqual(
    page2.eventTriggers.map(({ id }) => id),
    ["t2"],
  );
});

test("snapshot preserves leader domains, counts the long tail and includes AI search gaps", async (t) => {
  const points = [
    { brand: "A", domain: "a.example", mentions: 12, trend: [] },
    { brand: "B", domain: null, mentions: 10 },
  ];
  const aiSearchGaps = [1, 4, 3].map((opportunity) => ({
    id: String(opportunity),
    query: "Query " + opportunity,
    opportunity,
    variants: ["extra"],
  }));
  t.mock.method(globalThis, "fetch", async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/visibility/overview"))
      return Response.json({ organization, configured: true, engines: [snapshotEngine] });
    if (path.endsWith("/visibility/competitor-share"))
      return Response.json({
        organization,
        configured: true,
        points,
        timeseries: [{ brand: "Other", day: "2026-01-01", mentions: 1 }],
      });
    if (path.endsWith("/gaps"))
      return Response.json({
        organization,
        hasScanData: true,
        snapshotReady: true,
        promptGaps: [],
        searchGaps: [],
        aiSearchGaps,
      });
    return Response.json({ error: "Unavailable" }, { status: 503 });
  });
  const result = await call("get_geo_snapshot", { project_id: "p" }, "?toolsets=aeo");
  assert.ok(!result.isError, result.content[0].text);
  const snapshot = result.structuredContent;
  assert.deepEqual(snapshot.competitors, {
    tracked: 3,
    leaders: [{ brand: "A", domain: "a.example", mentions: 12 }, points[1]],
  });
  assert.equal(snapshot.contentGaps.snapshotReady, true);
  assert.equal(snapshot.contentGaps.aiSearchGapCount, 3);
  assert.deepEqual(
    snapshot.contentGaps.topAiSearchGaps.map((row) => row.opportunity),
    [4, 3],
  );
  assert.match(snapshot.countingNote, /unscored/);
  assert.equal(snapshot.recommendedNextActions[0].tool, "list_geo_whats_next");
});

test("AEO discovery, prompts and direct calls enforce the same read-only catalog", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const query = "?toolsets=aeo";
  const { tools } = await rpc("tools/list", {}, query);
  assert.ok(tools.every((tool) => tool.annotations.readOnlyHint === true));
  const names = new Set(tools.map((t) => t.name));
  const { AEO_TOOLS } = await import("../build/constants/toolset.js");
  assert.equal(names.size, 33);
  assert.deepEqual(names, new Set([...AEO_TOOLS, "whoami", "list_workspaces", "list_settings", "get_credits"]));
  const { prompts } = await rpc("prompts/list", {}, query);
  assert.deepEqual(
    prompts.map((p) => p.name),
    ["geo-health-check"],
  );
  const prompt = await rpc("prompts/get", { name: "geo-health-check", arguments: {} }, query);
  const { instructions } = await rpc(
    "initialize",
    { protocolVersion: "2025-06-18", clientInfo: { name: "test", version: "1" }, capabilities: {} },
    query,
  );
  for (const [, name] of (instructions + prompt.messages[0].content.text).matchAll(/`([a-z]+(?:_[a-z0-9]+)+)`/g))
    assert.ok(names.has(name), name);
  for (const [name, args] of Object.entries({
    submit_feedback: { message: "Example feedback" },
    create_geo_scan: { project_id: "p" },
    create_post: { title: "Draft", content_type: "blog_post" },
    archive_geo_persona: { project_id: "p", persona_id: "x" },
    plan_geo_content_brief: { project_id: "p", topic: "Example article" },
  })) {
    assert.ok(!names.has(name));
    const result = await call(name, args, query);
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /not found/);
  }
  const mixed = await rpc("tools/list", {}, "?toolsets=aeo,content");
  assert.ok(mixed.tools.some((t) => t.name === "create_post"));
  assert.ok(!mixed.tools.some((t) => t.name === "create_geo_scan"));
});

test("cited platforms page large responses without dropping groups or changing upstream filters", async (t) => {
  const entry = {
    platform: "reddit",
    citations: 6,
    previousCitations: null,
    trend: null,
    engines: ["openai/chatgpt"],
    prompts: [],
    lastCitedAt: "2026-10-31T10:00:00.000Z",
    brandState: "absent",
    competitorsPresent: [],
    url: "https://reddit.com/",
    label: "x".repeat(4000),
  };
  const pages = Array.from({ length: 20 }, (_, i) => ({
    ...entry,
    title: String(i),
    group: null,
    shelfSourceId: null,
  }));
  const groups = pages.slice(0, 7).map(({ title }) => ({ ...entry, key: title, pageCount: 1 }));
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(new URL(url).searchParams.get("limit"), "20");
    assert.ok(!new URL(url).searchParams.has("cursor"));
    return Response.json({
      organization,
      pages,
      groups,
      from: "2026-10-01",
      to: "2026-10-31",
      trackedEngines: [],
      platforms: [],
    });
  });
  let cursor;
  const titles = [],
    keys = [];
  do {
    const result = await call("list_cited_platforms", { project_id: "p", limit: 20, cursor });
    assert.ok(!result.isError, result.content[0].text);
    const data = JSON.parse(result.content[0].text);
    assert.equal(data.totalCount, 27);
    titles.push(...data.pages.map((row) => row.title));
    keys.push(...data.groups.map((row) => row.key));
    assert.ok(data.nextCursor === null || Number(data.nextCursor) > Number(cursor ?? 0));
    cursor = data.nextCursor;
  } while (cursor);
  assert.deepEqual(
    titles,
    pages.map((p) => p.title),
  );
  assert.deepEqual(
    keys,
    groups.map((g) => g.key),
  );
});

test("invalid or stale offsets return a cursor error, not an empty last page", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      organization,
      queries: [{ query: "a" }],
      pages: [{ path: "/" }],
      sources: [],
      points: [{ brand: "A", mentions: 1 }],
      timeseries: [],
      checksByDay: [],
    }),
  );
  for (const [name, cursor] of [
    ["list_geo_fanouts", "broken"],
    ["list_geo_fanouts", "1"],
    ["get_geo_competitor_share", "2"],
    ["get_geo_traffic_journey_stats", "2"],
  ]) {
    const result = await call(name, { project_id: "p", cursor });
    assert.equal(result.isError, true, name);
    assert.match(result.content[0].text, /cursor/i);
  }
});

test("dense competitor trends page with their chart and retain the full denominator", async (t) => {
  const points = Array.from({ length: 50 }, (_, i) => ({ brand: "Brand " + i, domain: null, mentions: 30 }));
  const timeseries = points.flatMap(({ brand }) =>
    Array.from({ length: 30 }, (_, i) => ({ brand, day: "2026-11-" + String(i + 1).padStart(2, "0"), mentions: 1 })),
  );
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(!new URL(url).searchParams.has("cursor"));
    return Response.json({ organization, configured: true, points, timeseries, checksByDay: [] });
  });
  let cursor;
  const seen = [];
  do {
    const result = await call("get_geo_competitor_share", {
      project_id: "p",
      days: 30,
      limit: 50,
      include_trends: true,
      cursor,
    });
    assert.ok(!result.isError, result.content[0].text);
    const data = JSON.parse(result.content[0].text);
    const names = data.points.map((p) => p.brand);
    assert.ok(names.length > 0 && names.length < 50);
    assert.deepEqual(
      result._meta["notra/shareOfVoiceTrend"].brands.map((row) => row.brand),
      names,
    );
    assert.equal(data.timeseries.length, 30 * names.length);
    assert.equal(data.points[0].trend[0].value, 0.02);
    assert.equal(data.totalMentions, 1500);
    assert.equal(data.otherBrands.mentions, 1500 - data.timeseries.length);
    seen.push(...names);
    assert.ok(seen.length <= 50);
    cursor = data.nextCursor;
  } while (cursor);
  assert.deepEqual(
    seen,
    points.map((p) => p.brand),
  );
});
