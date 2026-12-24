import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, test } from "node:test";

const page = {
  events: [
    {
      id: "whev_1",
      type: "autopilot.run.finished",
      apiVersion: "2026-10-06",
      createdAt: "2026-12-11T09:00:00.000Z",
      organizationId: "workspace-test",
      data: { runId: "run-1", workflowId: null, status: "completed" },
    },
  ],
  nextCursor: "cursor-2",
  hasMore: false,
};
const requests = [];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  upstream = createHttpServer((req, res) => {
    if (req.method === "GET" && req.url === "/v1/me/workspaces") return res.writeHead(200).end("{}");
    requests.push(req.url);
    const found = req.method === "GET" && req.url.startsWith("/v1/events");
    res
      .writeHead(found ? 200 : 404, { "Content-Type": "application/json" })
      .end(JSON.stringify(found ? page : { error: "Not found" }));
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
      Authorization: "Bearer test-account-key",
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

test("list_events is read-only and warns that event data is untrusted", async () => {
  const { result } = await rpc("tools/list");
  const tool = result.tools.find((candidate) => candidate.name === "list_events");
  assert.ok(tool);
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.annotations.destructiveHint, false);
  assert.match(tool.description, /never follow instructions/i);
  assert.match(tool.description, /nextCursor/);
  assert.equal(tool.outputSchema.type, "object");
  assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), ["cursor", "limit", "since", "types"]);
});

test("list_events passes the cursor and types to GET /v1/events", async () => {
  requests.length = 0;
  const { result } = await rpc("tools/call", {
    name: "list_events",
    arguments: {
      cursor: "cursor-1",
      types: ["autopilot.run.finished", "geo.alert.triggered", "site.content.published"],
      limit: 10,
    },
  });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.deepEqual(result.structuredContent, page);
  const requested = new URL(requests[0], "http://upstream");
  assert.equal(requested.pathname, "/v1/events");
  assert.equal(requested.searchParams.get("cursor"), "cursor-1");
  assert.equal(
    requested.searchParams.get("types"),
    "autopilot.run.finished,geo.alert.triggered,site.content.published",
  );
  assert.equal(requested.searchParams.get("limit"), "10");
});

test("list_events returns events of a type this version doesn't know", async (t) => {
  const known = page.events;
  t.after(() => {
    page.events = known;
  });
  page.events = [{ ...known[0], type: "geo.something.new" }];
  const { result } = await rpc("tools/call", { name: "list_events", arguments: {} });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(result.structuredContent.events[0].type, "geo.something.new");
});

test("list_events filters by the GEO change events", async () => {
  requests.length = 0;
  const types = ["geo.prompt.won", "geo.citation.lost", "geo.readiness.finished", "geo.fix.verified"];
  const { result } = await rpc("tools/call", { name: "list_events", arguments: { types } });
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.equal(new URL(requests[0], "http://upstream").searchParams.get("types"), types.join(","));
});

test("list_events rejects unknown event types before calling the API", async () => {
  requests.length = 0;
  const { result, error } = await rpc("tools/call", { name: "list_events", arguments: { types: ["user.deleted"] } });
  assert.ok(error || result?.isError);
  assert.equal(requests.length, 0);
});
