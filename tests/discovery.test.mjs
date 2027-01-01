import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { test } from "node:test";

test("discovery reuses only matching, verified static lists and keeps each caller's id", async (t) => {
  const verified = [];
  const api = createServer((req, res) => {
    const key = req.headers.authorization;
    verified.push(key);
    res.writeHead(key === "Bearer bad" ? 401 : key === "Bearer down" ? 503 : 200).end("{}");
  }).listen(0, "127.0.0.1");
  t.after(() => api.close());
  await once(api, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${api.address().port}`;
  process.env.NOTRA_GEO_TOKEN = "";
  process.env.NOTRA_MCP_TOOLSETS = "";
  const { createServer: createMcp } = await import("../build/server.js");
  const { cacheDiscovery } = await import("../build/utils/discovery.js");
  const server = createMcp();
  let dispatched = 0;
  server.use("/mcp", cacheDiscovery({ name: "notra", version: "test" }));
  server.use("/mcp", async (c, next) => {
    dispatched++;
    if (c.req.header("X-Paged")) return c.json({ result: { tools: [], nextCursor: "more" }, jsonrpc: "2.0", id: 17 });
    await next();
  });
  const { url } = await server.listen(0, { host: "127.0.0.1" });
  t.after(() => server.close());
  async function send(id, { method = "tools/list", query = "", token = "one", params = {}, headers = {} } = {}) {
    const response = await fetch(url + query, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "Mcp-Protocol-Version": "2025-06-18",
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: "2.0", method, id, params }),
    });
    const text = await response.text();
    if (!response.ok) return response.status;
    const reply = JSON.parse(text.replace(/^event: message\ndata: /, ""));
    assert.equal(reply.id, id);
    return reply.result;
  }
  for (const method of ["tools/list", "resources/list", "prompts/list"]) {
    const first = await send(1, { method });
    assert.ok(first);
    const count = dispatched;
    assert.deepEqual(await send('2"\n☃', { method, token: "two" }), first);
    for (const progressToken of [0, "next"]) {
      const params = { _meta: { progressToken, requestNumber: progressToken, traceparent: "trace" } };
      assert.deepEqual(await send(progressToken, { method, params }), first);
    }
    assert.equal(dispatched, count);
    await send(3, { method, params: { _meta: { progressToken: 1.5 } } });
    assert.equal(dispatched, count + 1);
    const uncached = await send(4, { method, token: "two", params: { _meta: { trace: "x".repeat(4096) } } });
    assert.deepEqual(uncached, first);
    assert.equal(dispatched, count + 2);
  }
  assert.deepEqual(verified, ["Bearer one", "Bearer two"]);
  const init = {
    method: "initialize",
    params: { protocolVersion: "2025-06-18", clientInfo: { name: "fixture", version: "1" }, capabilities: {} },
  };
  const hello = await send(1, init);
  const handshakes = dispatched;
  assert.deepEqual(await send(2, init), hello);
  assert.equal(dispatched, handshakes);
  assert.notEqual((await send(3, { ...init, query: "?toolsets=core" })).instructions, hello.instructions);
  assert.equal(await send(3, { token: "bad" }), 401);
  assert.equal(await send(4, { token: "down" }), 502);
  assert.equal(await send(5, { headers: { Accept: "application/json" } }), 406);
  assert.equal(await send(6, { query: "?toolsets=missing" }), 400);
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "resources/list" });
  const request = (port) =>
    new Request(`http://127.0.0.1:${port}/mcp`, {
      method: "POST",
      headers: {
        Host: `127.0.0.1:${port}`,
        Authorization: "Bearer one",
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "Content-Length": String(Buffer.byteLength(body)),
      },
      body,
    });
  for (const port of [3000, 3001, 3000]) {
    const response = await server.fetch(request(port));
    assert.ok((await response.text()).includes(`http://127.0.0.1:${port}`));
  }
  const all = await send(7);
  assert.ok((await send(8, { query: "?toolsets=core" })).tools.length < all.tools.length);
  assert.notDeepEqual(await send(9, { query: "?schemas=full" }), all);
  const count = dispatched;
  await send(10, { params: { cursor: "cursor" } });
  await send(11, { params: { cursor: "cursor" } });
  assert.equal(dispatched, count + 2);
  const paged = { query: "?toolsets=coding", headers: { "X-Paged": "1" } };
  assert.equal((await send(17, paged)).nextCursor, "more");
  assert.equal((await send(17, paged)).nextCursor, "more");
  assert.equal(dispatched, count + 4);
});
