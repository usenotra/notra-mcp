import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "../build/server.js";
import { MCP_HOSTED_URL } from "../build/constants/http.js";

const server = createServer();
function request(accept, method = "GET") {
  return server.fetch(new Request(MCP_HOSTED_URL, { method, headers: { accept } }));
}

test("browser navigation serves the public connection guide", async () => {
  const response = await request("text/html,application/xhtml+xml,*/*;q=0.8");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/);
  assert.match(response.headers.get("vary"), /Accept/);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const html = await response.text();
  assert.ok(html.includes(`${MCP_HOSTED_URL}?toolsets=coding`));
  assert.ok(html.includes(`claude mcp add --transport http notra ${MCP_HOSTED_URL}`));
  assert.ok(html.includes(`codex mcp add notra --url ${MCP_HOSTED_URL}`));
  assert.ok(html.includes('<base href="https://www.usenotra.com/">'));
  assert.ok(html.includes('id="notra-mcp"'));
  assert.ok(html.includes('href="/mcp-embed/connect.css"'));
  assert.ok(html.includes('src="/mcp-embed/connect.js"'));
  const head = await request("text/html", "HEAD");
  assert.equal(head.status, 200);
  assert.equal(await head.text(), "");
});

test("protocol requests still require OAuth", async () => {
  for (const accept of ["*/*", "application/json", "text/event-stream", "text/html;q=0, */*"]) {
    const response = await request(accept);
    assert.equal(response.status, 401, accept);
    assert.match(response.headers.get("www-authenticate"), /^Bearer/);
  }
  assert.equal((await request("text/html", "POST")).status, 401);
});

test("an MCP initialization after browser navigation still gets the resource challenge", async () => {
  await request("text/html");
  const response = await server.fetch(
    new Request(MCP_HOSTED_URL, {
      method: "POST",
      headers: { accept: "application/json, text/event-stream", "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", clientInfo: { name: "test", version: "1" }, capabilities: {} },
      }),
    }),
  );
  assert.equal(response.status, 401);
  assert.match(response.headers.get("content-type"), /application\/json/);
  assert.match(response.headers.get("www-authenticate"), /resource_metadata="[^"]+\/oauth-protected-resource\/mcp"/);
  assert.equal((await request("text/html")).status, 200);
});
