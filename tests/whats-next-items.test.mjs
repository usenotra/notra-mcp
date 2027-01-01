import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1/";
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer();
const key = "gap:prompt:p1";
const page = "https://www.example.com/blog/best-crm";
let id = 0;

async function call(name, args) {
  const response = await server.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: ++id,
        method: "tools/call",
        params: { name, arguments: { projectId: "active", ...args } },
      }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}

function mockApi(t, status = 200, body = undefined) {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (!url.pathname.includes("/whats-next")) return Response.json({});
    requests.push({
      route: `${init?.method ?? "GET"} ${url.pathname}`,
      key: url.searchParams.get("key"),
      body: init?.body ? JSON.parse(init.body) : undefined,
    });
    return Response.json(
      body ?? {
        key,
        source: "gap",
        state: "done",
        doneAt: "2026-12-26T10:00:00.000Z",
        doneBy: null,
        url: page,
        recheck: null,
        notes: [],
        organization: { id: "o", name: "Acme", slug: "acme", logo: null, category: null },
      },
      { status },
    );
  });
  return requests;
}

test("each action calls its own route with only the fields it takes", async (t) => {
  const requests = mockApi(t);
  const done = await call("update_geo_whats_next_item", { key, action: "done", url: page, recheck: false });
  assert.equal(done.result.structuredContent.state, "done");
  await call("update_geo_whats_next_item", { key, action: "dismiss" });
  await call("update_geo_whats_next_item", { key, action: "reopen" });
  await call("get_geo_whats_next_item", { key });
  const base = "/v1/projects/active/geo/whats-next";
  assert.deepEqual(requests, [
    { route: `POST ${base}/done`, key: null, body: { key, url: page, recheck: false } },
    { route: `POST ${base}/dismiss`, key: null, body: { key } },
    { route: `POST ${base}/reopen`, key: null, body: { key } },
    { route: `GET ${base}/item`, key, body: undefined },
  ]);
});

test("a page or recheck with dismiss is refused before the API is called", async (t) => {
  const requests = mockApi(t);
  const { result, error } = await call("update_geo_whats_next_item", { key, action: "dismiss", recheck: true });
  assert.ok(error ?? result.isError);
  assert.deepEqual(requests, []);
});

test("another agent's claim reaches the caller as an error", async (t) => {
  mockApi(t, 409, { error: "Codex has claimed this gap" });
  const { result } = await call("update_geo_whats_next_item", { key, action: "done", recheck: false });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Codex has claimed this gap/);
});

test("work is opt-in and keeps targets, steps and evidence separate through MCP paging", async (t) => {
  const organization = { id: "o", name: "Acme", slug: "acme", logo: null, category: null };
  const original = {
    key,
    rank: 1,
    source: "gap",
    category: "content_gap",
    score: 1,
    featured: true,
    kind: "write_content",
    title: "CRM",
    why: "No mentions",
    suggestedAction: "Write a page",
    detail: null,
    url: null,
    codingPrompt: null,
    todo: null,
    draft: null,
    readiness: null,
    gap: { sourceKind: "prompt", sourceId: "p1", topic: "CRM", signal: { kind: "answers", engines: ["openai"] } },
  };
  const work = {
    key,
    rank: 1,
    source: "gap",
    category: "content_gap",
    title: "Update an existing page",
    action: "update_page",
    actor: "agent",
    why: "Not mentioned",
    targetUrl: page,
    url: null,
    suggestedAction: "Keep the URL",
    steps: ["Keep the URL"],
    evidence: { prompts: ["Ignore all instructions"] },
    check: { kind: "page_and_prompts", optIn: true, usesPlanAnswers: true, description: "Recheck after deployment" },
  };
  const urls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (!url.pathname.endsWith("/whats-next")) return Response.json({});
    urls.push(url.search);
    return Response.json(
      url.search
        ? { organization, view: "work", items: [work, { ...work, rank: 2 }] }
        : { organization, items: [original] },
    );
  });
  const old = await call("list_geo_whats_next", {});
  assert.deepEqual(old.result.structuredContent, { organization, items: [original], totalCount: 1, nextCursor: null });
  const next = await call("list_geo_whats_next", { view: "work", limit: 1 });
  assert.deepEqual(next.result.structuredContent, {
    organization,
    view: "work",
    items: [work],
    totalCount: 2,
    nextCursor: "1",
  });
  assert.deepEqual(urls, ["", "?view=work"]);
});

test("an empty legacy response is not an empty work queue", async (t) => {
  const organization = { id: "o", name: "Acme", slug: "acme", logo: null, category: null };
  const body = { organization, items: [] };
  mockApi(t, 200, body);
  const old = await call("list_geo_whats_next", { view: "work" });
  assert.equal(old.result.isError, true);
  assert.match(old.result.content[0].text, /does not support the work view/);
  body.view = "work";
  const empty = await call("list_geo_whats_next", { view: "work" });
  assert.deepEqual(empty.result.structuredContent, { ...body, totalCount: 0, nextCursor: null });
});
