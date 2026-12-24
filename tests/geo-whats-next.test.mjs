import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1/";
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer();
const organization = { id: "test", name: "Test", slug: "test", logo: null, category: null };
const item = {
  key: "gap:prompt:p1",
  source: "gap",
  state: "done",
  doneAt: "2026-12-24T10:00:00.000Z",
  doneBy: null,
  url: "https://example.com/crm",
  recheck: {
    status: "verified",
    finished: true,
    checking: false,
    nextCheckAt: null,
    lastCheckedAt: "2026-12-25T10:00:00.000Z",
    checks: 1,
    confirmedBy: "answers",
    reasons: [],
    page: null,
    prompts: [{ promptId: "p1", prompt: "best crm", engines: [{ engine: "openai", mentioned: true }] }],
  },
  notes: [],
  organization,
};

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
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}

function mockApi(t, response = () => Response.json(item)) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    calls.push([init?.method ?? "GET", url.pathname, url.searchParams.get("key") ?? JSON.parse(init.body)]);
    return response();
  });
  return calls;
}

test("the What's next tools call their routes and return the item", async (t) => {
  const calls = mockApi(t);
  const base = "/v1/projects/active/geo/whats-next";
  const target = { projectId: "active", key: "gap:prompt:p1" };
  const done = { url: "https://example.com/crm", recheck: true, agent: "Claude Code" };
  for (const [name, args] of [
    ["get_geo_whats_next_item", target],
    ["mark_geo_whats_next_done", { ...target, ...done }],
    ["dismiss_geo_whats_next_item", target],
    ["reopen_geo_whats_next_item", target],
  ]) {
    const { result, error } = await rpc("tools/call", { name, arguments: args });
    assert.equal(error, undefined, name);
    assert.equal(result.isError, undefined, JSON.stringify(result));
    assert.equal(result.structuredContent.recheck.confirmedBy, "answers");
  }
  assert.deepEqual(calls, [
    ["GET", `${base}/item`, "gap:prompt:p1"],
    ["POST", `${base}/done`, { key: "gap:prompt:p1", ...done }],
    ["POST", `${base}/dismiss`, { key: "gap:prompt:p1" }],
    ["POST", `${base}/reopen`, { key: "gap:prompt:p1" }],
  ]);
});

test("a refusal reaches the agent with Notra's reason", async (t) => {
  mockApi(t, () => Response.json({ error: "Codex is working on this until 10:00." }, { status: 409 }));
  const { result } = await rpc("tools/call", {
    name: "dismiss_geo_whats_next_item",
    arguments: { projectId: "active", key: "gap:prompt:p1" },
  });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /Codex is working on this/);
});

test("the tools are in the geo toolset and only reading one is read-only", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({}));
  const { tools } = (await rpc("tools/list", {}, "?toolsets=geo")).result;
  const hints = Object.fromEntries(
    tools
      .filter(({ name }) => /whats_next/.test(name))
      .map(({ name, annotations }) => [name, annotations.readOnlyHint]),
  );
  assert.deepEqual(hints, {
    list_geo_whats_next: true,
    get_geo_whats_next_item: true,
    mark_geo_whats_next_done: false,
    dismiss_geo_whats_next_item: false,
    reopen_geo_whats_next_item: false,
  });
});
