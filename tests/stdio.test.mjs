import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("stdio carries the 2026 request envelope through discovery, resource reads and tool calls", () => {
  const _meta = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientInfo": { name: "stdio-test", version: "1" },
    "io.modelcontextprotocol/clientCapabilities": {},
  };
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
  assert.match(replies.get(3).content[0].text, /projectId/);
  assert.deepEqual(replies.get(4), {});
});

test("stdio drains the entire catalog at EOF and omits cancelled replies", () => {
  const messages = [
    { id: 0, method: "tools/list" },
    { id: "cancel", method: "ping" },
    { method: "notifications/cancelled", params: { requestId: "cancel" } },
    { id: 2, method: "ping" },
  ];
  const child = spawnSync(process.execPath, ["build/index.js"], {
    env: { ...process.env, NOTRA_API_KEY: "synthetic", NOTRA_MCP_TOOLSETS: "", NOTRA_API_BASE: "http://127.0.0.1:1" },
    input: messages.map((message) => JSON.stringify({ jsonrpc: "2.0", ...message })).join("\n") + "\n",
    encoding: "utf8",
    timeout: 10000,
    maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(child.status, 0, child.stderr);
  const replies = child.stdout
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
