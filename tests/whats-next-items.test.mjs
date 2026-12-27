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
