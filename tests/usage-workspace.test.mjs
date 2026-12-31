import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { after, before, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const secret = "synthetic-workspace-usage-secret-1";
const resource = "https://mcp.example/mcp";
const children = [];
let signingKey, jwk, server;

async function start(usageSecret) {
  const child = fork(new URL("./fixtures/hosted-usage.mjs", import.meta.url), {
    silent: true,
    env: {
      PORT: "0",
      WORKOS_AUTHKIT_DOMAIN: "issuer.example",
      NOTRA_API_BASE: "https://api.example",
      NOTRA_MCP_RESOURCE: resource,
      NOTRA_GEO_TOKEN: "test-geo-token",
      NOTRA_MCP_USAGE_SECRET: usageSecret,
      PUBLIC_JWK: JSON.stringify(jwk),
    },
  });
  children.push(child);
  child.stderr.pipe(process.stderr);
  for await (const line of createInterface({ input: child.stdout })) {
    const port = line.match(/listening on port (\d+)/)?.[1];
    if (port) return { child, url: `http://127.0.0.1:${port}/mcp` };
  }
  assert.fail("MCP server exited before listening");
}

before(async () => {
  const keys = await generateKeyPair("RS256");
  signingKey = keys.privateKey;
  jwk = await exportJWK(keys.publicKey);
  server = await start(secret);
});

after(() => {
  for (const child of children) child.kill();
});

function token(claims) {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer("https://issuer.example")
    .setAudience(resource)
    .setSubject("user_1")
    .setExpirationTime("5m")
    .sign(signingKey);
}

async function rpc(key, method, { instance = server, scope, selection, tool = "get_credits" } = {}) {
  const signal = AbortSignal.timeout(5000);
  const sent = once(instance.child, "message", { signal });
  const params =
    method === "initialize"
      ? { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fixture", version: "1" } }
      : method === "tools/call"
        ? { name: tool, arguments: {} }
        : {};
  const response = await fetch(instance.url + (scope ? `/${scope}` : ""), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      ...(selection ? { "X-Notra-Organization-Id": selection } : {}),
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      "MCP-Protocol-Version": "2025-06-18",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal,
  });
  const body = await response.text();
  assert.equal(response.status, 200, body);
  if (key === "slow-key") {
    assert.match(body, /Private One/);
    instance.child.send("release lookup");
  }
  const [delivery] = await sent;
  const batch = JSON.parse(delivery.body);
  assert.equal(batch.type, "mcp");
  assert.equal(batch.events.length, 1);
  const [event] = batch.events;
  assert.equal(event.method, method);
  assert.ok(event.sessionId.length <= 128);
  assert.ok(!delivery.body.includes(key));
  assert.doesNotMatch(delivery.body, /Private One|Private Two|first-slug|second-slug|forged-selection|test-geo-token/);
  assert.equal(event.arguments, undefined);
  assert.equal(event.response, undefined);
  assert.equal(event.errorMessage, undefined);
  return { ...event, lookups: delivery.lookups };
}

test("OAuth keeps its user across workspaces and uses consent, not the header", async () => {
  const key = await token({ "urn:notra:workspace": "ws_1", "urn:notra:access": "full" });
  const init = await rpc(key, "initialize", { selection: "forged-selection" });
  assert.match(init.sessionId, /^ws:ws_1:oauth:/);
  for (const method of ["tools/list", "tools/call"]) {
    const event = await rpc(key, method);
    assert.equal(event.sessionId, init.sessionId);
    assert.equal(event.userId, "user_1");
    assert.equal(event.lookups, 0);
  }
  const other = await rpc(await token({ "urn:notra:workspace": "ws_2" }), "tools/list");
  assert.equal(other.userId, "user_1");
  assert.match(other.sessionId, /^ws:ws_2:oauth:/);
  const legacy = await rpc(await token({ org_id: "org_workos" }), "tools/list");
  assert.match(legacy.sessionId, /^ws:ws_1:oauth:/);
});

test("one key keeps its workspace and pseudonym across methods and replicas, not its session UUID", async () => {
  const init = await rpc("single-key", "initialize");
  const beforeDiscovery = await rpc("single-key", "tools/call");
  const list = await rpc("single-key", "tools/list");
  const call = await rpc("single-key", "tools/call");
  assert.match(call.sessionId, /^ws:ws_1:key-[\w-]{22}:[\da-f-]{36}$/);
  assert.equal(call.userId, undefined);
  assert.equal(call.status, "ok");
  assert.equal(init.sessionId, list.sessionId);
  assert.equal(list.sessionId, call.sessionId);
  assert.equal(beforeDiscovery.lookups, init.lookups);
  assert.equal(list.lookups, init.lookups + 1, "tools/list independently verifies the key for discovery");
  assert.equal(call.lookups, list.lookups);
  const replica = await rpc("single-key", "tools/call", { instance: await start(secret) });
  assert.notEqual(replica.sessionId, call.sessionId);
  assert.equal(replica.sessionId.split(":")[2], call.sessionId.split(":")[2]);
});

test("older workspace responses identify a single or selected workspace but never a fallback", async () => {
  const single = await rpc("legacy-single-key", "tools/call");
  assert.match(single.sessionId, /^ws:ws_1:key-/);
  const unselected = await rpc("legacy-multi-key", "tools/list");
  assert.doesNotMatch(unselected.sessionId, /^ws:/);
  const selected = await rpc("legacy-multi-key", "tools/call", { selection: "second-slug" });
  assert.match(selected.sessionId, /^ws:ws_2:key-/);
});

test("only the API's selected workspace counts, never a fallback, an invalid selector or a rejected key", async () => {
  const unselected = await rpc("multi-key", "tools/list");
  assert.doesNotMatch(unselected.sessionId, /^ws:/);
  const first = await rpc("multi-key", "tools/call", { selection: "first-slug" });
  const second = await rpc("multi-key", "tools/call", { scope: "second-slug", selection: "first-slug" });
  assert.match(first.sessionId, /^ws:ws_1:key-/);
  assert.match(second.sessionId, /^ws:ws_2:key-/);
  assert.notEqual(first.sessionId.split(":")[2], second.sessionId.split(":")[2]);
  for (const key of ["multi-key", "wrong-key"]) {
    const bad = await rpc(key, "tools/call", { selection: "forged-selection" });
    assert.equal(bad.status, "tool_error");
    assert.doesNotMatch(bad.sessionId, /^ws:/);
    assert.equal(bad.userId, undefined);
  }
});

test("a stalled lookup cannot hold up a tool response and a failed lookup still reports the call", async () => {
  const call = await rpc("slow-key", "tools/call");
  assert.equal(call.status, "ok");
  assert.doesNotMatch(call.sessionId, /^ws:/);
});

test("a self-hosted server with just the existing GEO token performs no lookups or new attribution", async () => {
  const instance = await start();
  const call = await rpc("single-key", "tools/call", { instance });
  assert.match(call.sessionId, /^[\da-f-]{36}$/);
  assert.equal(call.userId, undefined);
  assert.equal(call.lookups, 0);
  const rejected = await rpc("wrong-key", "tools/call", { instance });
  assert.equal(rejected.status, "tool_error");
  assert.equal(rejected.lookups, 0);
});
