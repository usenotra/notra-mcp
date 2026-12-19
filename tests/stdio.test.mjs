import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { test } from "node:test";

const _meta = {
  "io.modelcontextprotocol/protocolVersion": "2026-07-28",
  "io.modelcontextprotocol/clientInfo": { name: "stdio-test", version: "1" },
  "io.modelcontextprotocol/clientCapabilities": {},
};

test("stdio delivers subscription acknowledgments before the stream closes", { timeout: 6000 }, async (t) => {
  const child = spawn(process.execPath, ["build/index.js"], {
    env: { ...process.env, NOTRA_API_KEY: "synthetic", NOTRA_API_BASE: "http://127.0.0.1:1" },
  });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout });
  const ack = once(lines, "line");
  child.stdin.write(
    JSON.stringify({
      jsonrpc: "2.0",
      id: 7,
      method: "subscriptions/listen",
      params: { _meta, notifications: { toolsListChanged: true } },
    }) + "\n",
  );
  const [line] = await ack;
  const reply = JSON.parse(line);
  assert.equal(reply.method, "notifications/subscriptions/acknowledged");
  assert.equal(reply.params._meta["io.modelcontextprotocol/subscriptionId"], 7);
  const next = once(lines, "line");
  child.stdin.write(
    JSON.stringify({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 7 } }) + "\n",
  );
  child.stdin.end(JSON.stringify({ jsonrpc: "2.0", id: 8, method: "ping" }) + "\n");
  const [ping] = await next;
  assert.deepEqual(JSON.parse(ping).result, {});
});

test("stdio carries the 2026 request envelope through discovery, resource reads and tool calls", () => {
  const messages = [
    { id: 1, method: "server/discover", params: { _meta } },
    { id: 2, method: "resources/read", params: { _meta, uri: "notra://geo/glossary" } },
    { id: 3, method: "tools/call", params: { _meta, name: "get_geo_snapshot", arguments: {} } },
    { id: 4, method: "ping" },
  ];
  const child = spawnSync(process.execPath, ["build/index.js"], {
    env: {
      ...process.env,
      NOTRA_API_KEY: "synthetic",
      NOTRA_MCP_TOOLSETS: "geo",
      NOTRA_API_BASE: "http://127.0.0.1:1",
    },
    input: messages.map((message) => JSON.stringify({ jsonrpc: "2.0", ...message })).join("\n") + "\n",
    encoding: "utf8",
    timeout: 10000,
  });
  assert.equal(child.status, 0, child.stderr);
  const replies = new Map(
    child.stdout
      .trim()
      .split("\n")
      .map((line) => {
        const reply = JSON.parse(line);
        assert.equal(reply.error, undefined, JSON.stringify(reply.error));
        return [reply.id, reply.result];
      }),
  );
  assert.ok(replies.get(1).supportedVersions.includes("2026-07-28"));
  assert.equal(replies.get(2).contents[0].uri, "notra://geo/glossary");
  assert.match(replies.get(3).content[0].text, /project_id/);
  assert.deepEqual(replies.get(4), {});
});

test("stdio drains the entire catalog at EOF and omits cancelled replies", async (t) => {
  const api = createServer((req, res) => {
    assert.equal(req.url, "/v1/me/workspaces");
    res.writeHead(200).end("{}");
  }).listen(0, "127.0.0.1");
  t.after(() => api.close());
  await once(api, "listening");
  const messages = [
    { id: 0, method: "tools/list" },
    { id: "cancel", method: "ping" },
    { method: "notifications/cancelled", params: { requestId: "cancel" } },
    { id: 2, method: "ping" },
  ];
  const child = spawn(process.execPath, ["build/index.js"], {
    env: {
      ...process.env,
      NOTRA_API_KEY: "synthetic",
      NOTRA_MCP_TOOLSETS: "",
      NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
    },
    timeout: 10000,
  });
  child.stdin.end(messages.map((message) => JSON.stringify({ jsonrpc: "2.0", ...message })).join("\n") + "\n");
  let output = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    output += chunk;
  });
  const [status] = await once(child, "close");
  assert.equal(status, 0);
  const replies = output
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.deepEqual(replies.map(({ id }) => id).sort(), [0, 2]);
  const tools = replies.find(({ id }) => id === 0).result.tools;
  assert.equal(new Set(tools.map(({ name }) => name)).size, tools.length);
  for (const name of ["list_posts", "get_geo_snapshot", "get_autopilot_status", "whoami"]) {
    assert.ok(
      tools.some((tool) => tool.name === name),
      name,
    );
  }
});
