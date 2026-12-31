import assert from "node:assert/strict";
import { test } from "node:test";
import { runInRequestScope } from "../build/utils/request-scope.js";

const base = "http://127.0.0.1:1";
process.env.NOTRA_API_BASE = `${base}/`;
process.env.NOTRA_MCP_ENABLE_OUTREACH = "true";
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer();
const organization = { id: "test", name: "Test", slug: "test", logo: null, category: null };
let id = 0;

async function rpc(method, params, search = "") {
  const response = await server.fetch(
    new Request(`http://localhost/mcp${search}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}

async function call(name, args = {}) {
  const { result, error } = await rpc("tools/call", { name, arguments: args });
  assert.equal(error, undefined);
  return result;
}

test("initialize describes only tools in this connection, even on concurrent requests", async () => {
  const init = { protocolVersion: "2025-06-18", clientInfo: { name: "test", version: "1" }, capabilities: {} };
  const [settings, reports, autopilot, pinned] = await Promise.all([
    rpc("initialize", init, "?toolsets=settings"),
    rpc("initialize", init, "?toolsets=content&toolsets=geo"),
    rpc("initialize", init, "?toolsets=autopilot"),
    runInRequestScope({ organizationScope: "test" }, () => rpc("initialize", init)),
  ]);
  assert.match(settings.result.instructions, /list_settings/);
  assert.doesNotMatch(settings.result.instructions, /create_post|get_geo_snapshot|autopilot|outreach/i);
  assert.match(reports.result.instructions, /list_post_authors/);
  assert.match(reports.result.instructions, /get_geo_snapshot/);
  assert.doesNotMatch(reports.result.instructions, /get_autopilot_status/);
  assert.match(autopilot.result.instructions, /list_outreach_pitches/);
  for (const connection of [autopilot, pinned]) {
    assert.match(connection.result.instructions, /get_autopilot_workflow.*save_autopilot_workflow.*dashboard/);
    assert.doesNotMatch(connection.result.instructions, /create_webhook_endpoint/);
  }
  assert.doesNotMatch(autopilot.result.instructions, /list_projects|list_posts/);
  assert.doesNotMatch(pinned.result.instructions, /list_workspaces/);
  assert.equal((await rpc("initialize", init, "?toolsets=typo")).error.code, -32602);
});

test("GEO instructions follow the ranked queue and only name tools this connection lists", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const init = { protocolVersion: "2025-06-18", clientInfo: { name: "test", version: "1" }, capabilities: {} };
  for (const query of [
    "",
    "?toolsets=geo",
    "?toolsets=core",
    "?toolsets=coding",
    "?toolsets=core,geo",
    "?toolsets=content,geo,admin",
  ]) {
    const { instructions } = (await rpc("initialize", init, query)).result;
    const tools = new Set((await rpc("tools/list", {}, query)).result.tools.map((tool) => tool.name));
    for (const [, name] of instructions.matchAll(/`([a-z]+(?:_[a-z0-9]+)+)`/g)) {
      if (name !== "author_ids" && name !== "idempotency_key") assert.ok(tools.has(name), `${query}: ${name}`);
    }
    if (!tools.has("list_geo_whats_next")) {
      assert.match(instructions, /get_geo_snapshot/);
      continue;
    }
    const loop = instructions.split("\n").find((line) => line.startsWith("GEO:"));
    assert.match(loop, /list_geo_whats_next.*codingPrompt.*claim_geo_content/);
    assert.match(loop, /get_geo_snapshot.*diagnos/);
    assert.match(loop, /[Cc]onfirm.*credits/);
    if (tools.has("list_events")) assert.match(loop, /list_events.*nextCursor.*cursor.*list_geo_whats_next/);
    if (tools.has("update_post")) {
      assert.match(loop, /claim_geo_content.*draft.*update_post/);
      assert.match(loop, /create_post.*release_geo_content_claim/);
    }
  }
});

test("admin tools are opt-in and an admin tool call without it names the toolset", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const names = async (search) => new Set((await rpc("tools/list", {}, search)).result.tools.map((tool) => tool.name));
  const [defaults, admin, adminOnly, content, geo] = await Promise.all([
    names(""),
    names("?toolsets=content,admin"),
    names("?toolsets=admin"),
    names("?toolsets=content"),
    names("?toolsets=geo"),
  ]);
  for (const name of ["delete_project", "deploy_site", "create_schedule"]) {
    assert.ok(!defaults.has(name), name);
  }
  assert.ok(defaults.has("update_feedback") && content.has("update_feedback"));
  assert.ok(content.has("list_projects") && content.has("generate_post") && !content.has("update_project"));
  assert.ok(defaults.has("generate_geo_personas") && geo.has("generate_geo_personas"));
  assert.ok(!adminOnly.has("update_feedback") && !adminOnly.has("generate_geo_personas"));
  assert.ok(admin.has("deploy_site") && admin.has("create_schedule") && admin.has("list_posts"));
  assert.ok(!content.has("deploy_site") && !geo.has("update_feedback"));
  const hidden = await call("delete_project", { projectId: "p" });
  assert.equal(hidden.isError, true);
  assert.match(hidden.content[0].text, /not found.*toolsets=.*admin.*NOTRA_MCP_TOOLSETS/);
  const init = { protocolVersion: "2025-06-18", clientInfo: { name: "test", version: "1" }, capabilities: {} };
  assert.match((await rpc("initialize", init)).result.instructions, /admin toolset/);
  assert.doesNotMatch((await rpc("initialize", init, "?toolsets=geo,admin")).result.instructions, /opt-in admin/);
});

test("the 1.6 GEO tool names stay callable, unlisted, and reach the same endpoints", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ error: "Not found" }, { status: 404 }));
  const listed = new Set((await rpc("tools/list")).result.tools.map((tool) => tool.name));
  for (const [name, args, method, path, body] of [
    ["archive_geo_persona", { projectId: "p", personaId: "x" }, "DELETE", "/geo/personas/x"],
    ["restore_geo_persona", { projectId: "p", personaId: "x" }, "POST", "/geo/personas/x/restore"],
    ["accept_geo_name_collision", { projectId: "p", collisionId: "c" }, "POST", "/geo/name-collisions/c/accept"],
    ["dismiss_geo_name_collision", { projectId: "p", collisionId: "c" }, "POST", "/geo/name-collisions/c/dismiss"],
    [
      "accept_geo_prompt_suggestion",
      { projectId: "p", suggestionId: "s" },
      "POST",
      "/geo/prompts/suggestions/s/accept",
    ],
    [
      "dismiss_geo_prompt_suggestion",
      { projectId: "p", suggestionId: "s" },
      "POST",
      "/geo/prompts/suggestions/s/dismiss",
    ],
    [
      "report_geo_content_agent_failure",
      { projectId: "p", briefId: "b", reason: "Build failed" },
      "POST",
      "/geo/claims/failure",
      { briefId: "b", reason: "Build failed" },
    ],
    ["list_geo_shelf_next", { projectId: "p" }, "GET", "/geo/shelf/next?limit=5"],
    [
      "get_geo_web_analytics_utm",
      { projectId: "p", dimension: "source" },
      "GET",
      "/geo/traffic/web/utm?dimension=source",
    ],
  ]) {
    assert.ok(!listed.has(name), name);
    const result = await call(name, args);
    assert.match(result.content[0].text, /HTTP 404/, name);
    const [url, init] = fetch.mock.calls.at(-1).arguments;
    assert.equal(`${init.method} ${url}`, `${method} ${base}/v1/projects/p${path}`, name);
    if (body) assert.deepEqual(JSON.parse(init.body), body, name);
  }
  const beforeInvalid = fetch.mock.callCount();
  const invalid = await call("archive_geo_persona", { projectId: "p", personaId: "x", name: "New" });
  assert.match(invalid.content[0].text, /archived.*on its own/);
  for (const [name, args, message] of [
    ["get_geo_web_analytics_utm", { projectId: "p" }, /dimension/],
    ["report_geo_content_agent_failure", { projectId: "p", briefId: "b" }, /reason/],
    ["report_geo_content_agent_failure", { projectId: "p", briefId: "b", reason: "" }, /reason/],
  ]) {
    const result = await call(name, args);
    assert.equal(result.isError, true, name);
    assert.match(result.content[0].text, message, name);
  }
  assert.equal(fetch.mock.callCount(), beforeInvalid);
  const release = await call("release_geo_content_claim", { projectId: "p", briefId: "b" });
  assert.match(release.content[0].text, /HTTP 404/);
  const [releaseUrl, releaseInit] = fetch.mock.calls.at(-1).arguments;
  assert.equal(releaseUrl, `${base}/v1/projects/p/geo/claims/release`);
  assert.deepEqual(JSON.parse(releaseInit.body), { briefId: "b" });
});

test("tool discovery names confirmations, author lookup and the Search Console handoff", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, `${base}/v1/me/workspaces`);
    return Response.json({});
  });
  const {
    result: { tools },
  } = await rpc("tools/list");
  const byName = (name) => tools.find((tool) => tool.name === name);
  for (const tool of tools.filter((t) => t.name.startsWith("delete_") || t.name === "resolve_geo_prompt_suggestion")) {
    assert.equal(tool.annotations.destructiveHint, true, tool.name);
    assert.match(tool.description, /confirm/i, tool.name);
  }
  assert.equal(byName("list_post_authors").annotations.readOnlyHint, true);
  assert.match(
    byName("create_post").inputSchema.properties.metadata.properties.author_ids.description,
    /list_post_authors/,
  );
  assert.match(byName("update_post").inputSchema.properties.author_ids.description, /list_post_authors/);
  assert.match(byName("list_geo_content_gaps").description, /google or bing/);
  assert.match(byName("list_geo_content_gaps").description, /at least half.*without competitors.*won gaps/);
  assert.match(byName("list_geo_content_gaps").description, /page fields.*Google-only/);
  assert.match(byName("list_autopilot_findings").description, /state.*verified/);
  for (const name of ["list_geo_search_console_declining_pages", "list_geo_search_console_opportunities"]) {
    assert.match(byName(name).description, /Autopilot.*geo\/search-console/);
  }
  const glossary = await rpc("resources/read", { uri: "notra://geo/glossary" });
  assert.match(glossary.result.contents[0].text, /Bing Webmaster Tools/);
});

test("new workspace authors are discoverable without returning long biographies", async (t) => {
  const author = { id: "a", name: "Zoë", slug: "zoe", title: null };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ organization, authors: [{ ...author, bio: "Long profile" }] }),
  );
  const result = await call("list_post_authors");
  assert.deepEqual(result.structuredContent, { organization, authors: [author] });
  assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  assert.equal(fetch.mock.calls[0].arguments[0], `${base}/v1/posts/authors`);
});

test("feedback submission and sender lookup honor the same configured API base", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async (url) =>
    url.includes("/me/workspaces")
      ? Response.json({
          currentWorkspace: organization,
          workspaces: [{ ...organization, status: "active", isCurrent: true, role: null }],
          authentication: { type: "apiKey" },
        })
      : Response.json({ feedback: { id: "f" }, deduplicated: true }),
  );
  const result = await call("submit_feedback", { message: "A synthetic report" });
  assert.deepEqual(result.structuredContent, { id: "f", deduplicated: true });
  const requests = fetch.mock.calls.map((c) => c.arguments);
  assert.equal(new URL(requests[0][0]).origin, base);
  assert.equal(requests[1][0], `${base}/v1/feedback/notra`);
  assert.equal(JSON.parse(requests[1][1].body).metadata.organizationId, organization.id);
});

test("bodyless scans and workflow runs don't announce malformed JSON, including on keyed retries", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Slow down" }, { status: 429, headers: { "Retry-After": "7" } }),
  );
  for (const [name, args] of [
    ["create_geo_scan", { projectId: "p" }],
    ["rescan_geo_prompt", { projectId: "p", promptId: "q" }],
    ["act_on_autopilot_workflow", { workflowId: "w", action: "run" }],
    ["create_post", { title: "Café", contentType: "blog_post" }],
    ["generate_post", { contentType: "changelog" }],
    ["run_autopilot", { kind: "links" }],
  ]) {
    for (const key of [undefined, `first-${name}`, `first-${name}`]) {
      const result = await call(name, { ...args, idempotencyKey: key });
      assert.equal(result.isError, true);
      assert.match(result.content[0].text, /HTTP 429.*Retry after 7s/, name);
      const [, init] = fetch.mock.calls.at(-1).arguments;
      const headers = new Headers(init.headers);
      assert.equal(headers.get("Idempotency-Key"), key ?? null);
      if (args.projectId || args.workflowId) {
        assert.equal(init.body, undefined);
        assert.equal(headers.has("Content-Type"), false);
      } else {
        assert.equal(headers.get("Content-Type"), "application/json");
        assert.deepEqual(JSON.parse(init.body), args);
      }
    }
  }
  const count = fetch.mock.callCount();
  for (const key of ["", "has spaces", "a".repeat(256), "🌻"])
    assert.equal((await call("create_geo_scan", { projectId: "p", idempotencyKey: key })).isError, true);
  assert.equal(fetch.mock.callCount(), count);
});

test("a paused project can follow the API's oneShot recovery and skip sequences", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ scanId: "scan", statusUrl: "https://example.org/status", organization }),
  );
  const options = { oneShot: true, includeSequences: false, engines: ["openai/chatgpt"] };
  const result = await call("create_geo_scan", { projectId: "project", ...options });
  assert.equal(result.structuredContent.scanId, "scan");
  const [url, init] = fetch.mock.calls[0].arguments;
  assert.equal(url, `${base}/v1/projects/project/geo/scans`);
  assert.deepEqual(JSON.parse(init.body), options);
});

test("sentiment text stays compact without removing daily series from charts or explicit requests", async (t) => {
  const summary = {
    totalChecks: 0,
    mentions: 0,
    positive: 0,
    neutral: 0,
    negative: 0,
    lastCheckedAt: null,
    score: null,
    classifiedMentions: 0,
    unknownMentions: 0,
    notMentioned: 0,
    positiveShare: null,
    neutralShare: null,
    negativeShare: null,
    classificationCoverage: null,
  };
  const current = { from: "2026-11-20", to: "2026-11-20" };
  const previous = { from: "2026-11-19", to: "2026-11-19" };
  const report = {
    configured: true,
    organization,
    summary,
    engines: [],
    points: [{ ...summary, day: current.from }],
    comparison: { current, previous, summary, engines: [], points: [{ ...summary, day: previous.from }], delta: null },
  };
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json(report));
  for (const includeDaily of [undefined, true]) {
    const result = await call("get_geo_sentiment", { projectId: "p", includeDaily });
    const text = JSON.parse(result.content[0].text);
    assert.deepEqual(result.structuredContent, report);
    assert.deepEqual(text.summary, summary);
    assert.deepEqual(text.points, includeDaily ? report.points : undefined);
    assert.deepEqual(text.comparison.points, includeDaily ? report.comparison.points : undefined);
    assert.equal(fetch.mock.calls.at(-1).arguments[0], `${base}/v1/projects/p/geo/sentiment`);
  }
});

test("a timed out write warns against duplicating the work", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new DOMException("Timeout", "TimeoutError");
  });
  const result = await call("create_post", { title: "Test", contentType: "blog_post" });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /timed out after 30s.*check its result before retrying/);
});

test("large content gaps and brand lists remain readable and page without lost rows", async (t) => {
  const rows = (length) => Array.from({ length }, (_, id) => ({ id: String(id), prompt: "語".repeat(500) }));
  const common = {
    engines: [],
    competitors: [],
    discoveredCompetitors: [],
    ownMentionRate: 0,
    opportunity: 1,
    brief: null,
  };
  const gaps = {
    promptGaps: rows(19).map((row) => ({
      ...common,
      ...row,
      title: null,
      mentionedEngines: [],
      searchQueries: [],
      engineCoverage: 0,
      won: false,
    })),
    searchGaps: rows(10).map((row) => ({
      ...row,
      title: null,
      impressions: 1,
      clicks: 0,
      position: 3,
      queries: [],
      brief: null,
      recommendation: { action: "create", reason: "Missing", targets: [] },
    })),
    aiSearchGaps: rows(100).map(({ id, prompt }) => ({
      ...common,
      id,
      query: prompt,
      variants: [],
      prompts: [],
      searches: 1,
    })),
  };
  const brands = rows(92).map(({ id, prompt }) => ({
    id,
    name: id,
    websiteUrl: "https://example.com",
    companyName: null,
    companyDescription: prompt,
    isDefault: id === "91",
    toneProfile: null,
    customTone: null,
    customInstructions: null,
    audience: null,
    language: null,
    createdAt: "2026-10-01",
    updatedAt: "2026-11-01",
  }));
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json({
      organization,
      ...(String(url).endsWith("/brand-identities")
        ? { brandIdentities: brands }
        : { ...gaps, hasScanData: true, snapshotReady: true }),
    }),
  );
  for (const [name, args, lists] of [
    ["list_geo_content_gaps", { project_id: "p" }, gaps],
    ["list_brand_identities", {}, { brandIdentities: [brands.at(-1), ...brands.slice(0, -1)] }],
  ]) {
    const keys = Object.keys(lists);
    const collected = Object.fromEntries(keys.map((key) => [key, []]));
    let cursor;
    do {
      const result = await call(name, { ...args, cursor, limit: 200 });
      assert.ok(!result.isError, result.content[0].text.slice(0, 200));
      const data = JSON.parse(result.content[0].text);
      assert.equal(data.totalCount, Object.values(lists).flat().length);
      for (const key of keys) collected[key].push(...data[key]);
      if (cursor === undefined) assert.ok(data.nextCursor);
      if (data.nextCursor !== null) assert.ok(Number(data.nextCursor) > Number(cursor ?? 0));
      cursor = data.nextCursor;
    } while (cursor !== null);
    assert.deepEqual(collected, lists);
  }
});

test("brief planning accepts negative answers and AI search gaps without waiting for research", async (t) => {
  const brief = {
    targetPrompt: "Question",
    intent: "",
    contentSubtype: "guide",
    workingTitle: "",
    audience: "",
    jobToBeDone: "",
    sections: [],
    questionsToAnswer: [],
    internalLinks: [],
    acceptanceChecklist: [],
  };
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ organization, brief, briefId: "b", status: "planning", runId: null, postId: null }),
  );
  for (const source_kind of ["sentiment", "ai_search"]) {
    const result = await call("plan_geo_content_brief", {
      project_id: "p",
      source_kind,
      source_id: "s",
      topic: "Example",
      wait: false,
    });
    assert.equal(result.structuredContent?.status, "planning", result.content[0].text);
    const [url, init] = fetch.mock.calls.at(-1).arguments;
    assert.equal(new URL(url).pathname, "/v1/projects/p/geo/briefs");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body), { sourceKind: source_kind, sourceId: "s", topic: "Example", wait: false });
  }
  const prompt = await rpc("prompts/get", { name: "close-content-gap", arguments: {} });
  assert.match(prompt.result.messages[0].content.text, /wait: false.*while approved or writing.*missing postId/s);
});
