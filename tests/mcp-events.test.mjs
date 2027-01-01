import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer as createHttpServer } from "node:http";
import { after, before, beforeEach, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";

const catalog = {
  events: [
    {
      name: "autopilot.run.finished",
      title: "Autopilot run finished",
      description: "An Autopilot run reached a terminal status.",
      delivery: ["webhook"],
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      payloadSchema: { type: "object", properties: { runId: { type: "string" } } },
    },
  ],
};
const subscription = {
  id: "sub_0123456789abcdef0123456789abcdef",
  refreshBefore: "2026-12-12T10:00:00.000Z",
  cursor: null,
  truncated: false,
  deliveryStatus: { active: true, lastDeliveryAt: null, lastError: null },
};
const requests = [];
let reply = () => [200, {}];
let upstream;
let server;
let url;
let nextId = 1;

before(async () => {
  process.env.WORKOS_AUTHKIT_DOMAIN = "events.example";
  process.env.NOTRA_MCP_RESOURCE = "https://mcp.example/mcp";
  upstream = createHttpServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    requests.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: body ? JSON.parse(body) : undefined,
    });
    const [status, payload] = await reply(req);
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(payload));
  }).listen(0, "127.0.0.1");
  await once(upstream, "listening");
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${upstream.address().port}`;
  delete process.env.NOTRA_MCP_TOOLSETS;
  const { createServer } = await import("../build/server.js");
  const { mcpEvents } = await import("../build/utils/mcp-events.js");
  server = createServer();
  server.use("/mcp", mcpEvents());
  ({ url } = await server.listen(0, { host: "127.0.0.1" }));
});

after(async () => {
  try {
    await server?.close();
  } finally {
    if (upstream) await new Promise((resolve) => upstream.close(resolve));
  }
});

beforeEach(() => {
  requests.length = 0;
  reply = (req) => {
    if (req.url === "/v1/events/catalog") return [200, catalog];
    if (req.url === "/v1/events/subscriptions") return [200, subscription];
    if (req.url === "/v1/events/subscriptions/unsubscribe") return [200, {}];
    return [404, { error: "Not found" }];
  };
});

async function post(method, params, headers = {}) {
  const id = nextId++;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(5_000),
  });
  const body = await response.text();
  const messages = response.headers.get("content-type")?.includes("text/event-stream")
    ? body
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => JSON.parse(line.slice(5)))
    : [JSON.parse(body)];
  return { status: response.status, message: messages.find((message) => message.id === id) };
}

const subscribeParams = {
  name: "autopilot.run.finished",
  arguments: {},
  delivery: { mode: "webhook", url: "https://hooks.example.com/mcp", secret: `whsec_${"a".repeat(32)}` },
  ttlMs: 3_600_000,
};

test("initialize advertises the events extension both ways", async () => {
  const { status, message } = await post("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "test", version: "1.0.0" },
  });
  assert.equal(status, 200);
  assert.deepEqual(message.result.capabilities.extensions["io.modelcontextprotocol/events"], {});
  assert.deepEqual(message.result.capabilities.events, {});
  assert.ok(message.result.capabilities.tools);
});

test("events/list checks API keys on every call", async () => {
  assert.deepEqual((await post("events/list")).message.result.events, catalog.events);
  reply = () => [401, { error: "Invalid key" }];
  assert.equal((await post("events/list")).message.error.code, -32024);
  assert.equal(requests.length, 2);
});

test("events/list reuses only a successful OAuth catalog for the exact grant, for five minutes", async (t) => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const jwk = await exportJWK(publicKey);
  const fetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (input, init) =>
    String(input) === "https://events.example/oauth2/jwks" ? Response.json({ keys: [jwk] }) : fetch(input, init),
  );
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const sign = async (subject, workspace, access, expiration = "10m") => {
    const token = await new SignJWT({ "urn:notra:workspace": workspace, "urn:notra:access": access })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer("https://events.example")
      .setAudience("https://mcp.example/mcp")
      .setSubject(subject)
      .setExpirationTime(expiration)
      .sign(privateKey);
    return { Authorization: `Bearer ${token}` };
  };
  const headers = await sign("one", "ws_a", "full");
  const list = async (auth = headers) => (await post("events/list", undefined, auth)).message;
  const respond = reply;
  reply = async (req) => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    return respond(req);
  };
  const [first, paired] = await Promise.all([list(), list()]);
  assert.deepEqual(first.result.events, catalog.events);
  assert.deepEqual(paired.result, first.result);
  assert.notEqual(first.id, paired.id);
  assert.equal(requests.length, 1);
  reply = () => [403, { error: "Access removed" }];
  assert.equal((await list({ ...headers, "Mcp-Method": "events/poll" })).error.code, -32020);
  assert.equal((await list(await sign("two", "ws_a", "full"))).error.code, -32024);
  assert.equal((await list(await sign("one", "ws_b", "full"))).error.code, -32024);
  assert.equal((await list(await sign("one", "ws_a", "write"))).error.code, -32024);
  t.mock.timers.tick(299_999);
  const repeated = await list();
  assert.deepEqual(repeated.result, first.result);
  assert.notEqual(repeated.id, first.id);
  assert.equal(requests.length, 4);
  t.mock.timers.tick(1);
  assert.equal((await list()).error.code, -32024);
  reply = () => [401, { error: "Invalid token" }];
  assert.equal((await list()).error.code, -32024);
  reply = () => [200, {}];
  assert.equal((await list()).result.events, undefined);
  reply = () => [200, { events: [] }];
  assert.deepEqual((await list()).result.events, []);
  assert.deepEqual((await list()).result.events, []);
  const renewed = await sign("one", "ws_a", "full", "1m");
  reply = () => [200, catalog];
  assert.deepEqual((await list(renewed)).result.events, catalog.events);
  t.mock.timers.tick(60_000);
  assert.equal((await post("events/list", undefined, renewed)).status, 401);
  assert.equal(requests.length, 9);
  const fresh = await sign("three", "ws_a", "full");
  reply = async () => {
    const failed = requests.length === 10;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return failed ? [403, { error: "Access removed" }] : [200, catalog];
  };
  const pair = await Promise.all([list(fresh), list(fresh)]);
  assert.equal(pair.find((message) => message.error)?.error.code, -32024);
  assert.deepEqual(pair.find((message) => message.result)?.result.events, catalog.events);
  assert.equal(requests.length, 11);
});

test("events/list returns Notra's catalog", async () => {
  const { message } = await post("events/list");
  assert.deepEqual(message.result, { resultType: "complete", events: catalog.events });
  assert.equal(requests[0].url, "/v1/events/catalog");
  assert.equal(requests[0].headers.authorization, "Bearer test-account-key");
});

test("events/subscribe forwards the params and returns the grant", async () => {
  const { message } = await post("events/subscribe", subscribeParams, { "Mcp-Name": "autopilot.run.finished" });
  assert.deepEqual(message.result, { resultType: "complete", ...subscription });
  assert.equal(requests[0].method, "POST");
  assert.equal(requests[0].url, "/v1/events/subscriptions");
  assert.deepEqual(requests[0].body, subscribeParams);
});

test("events/unsubscribe forwards only the key and returns an empty result", async () => {
  const { message } = await post("events/unsubscribe", {
    name: "autopilot.run.finished",
    delivery: { url: "https://hooks.example.com/mcp", secret: "ignored" },
  });
  assert.deepEqual(message.result, { resultType: "complete" });
  assert.deepEqual(requests[0].body, {
    name: "autopilot.run.finished",
    delivery: { url: "https://hooks.example.com/mcp" },
  });
});

const loggedEvent = {
  id: "whev_1",
  type: "autopilot.run.finished",
  apiVersion: "2026-10-06",
  createdAt: "2026-12-19T20:00:00.000Z",
  organizationId: "org_1",
  data: { runId: "run_1", workflowId: null, status: "completed" },
};

test("events/poll from null starts at the event log's head and returns no events", async () => {
  reply = () => [200, { events: [loggedEvent], nextCursor: "head", hasMore: true }];
  const { message } = await post(
    "events/poll",
    { name: "autopilot.run.finished", arguments: {}, cursor: null },
    { "Mcp-Name": "autopilot.run.finished" },
  );
  assert.deepEqual(message.result, {
    resultType: "complete",
    events: [],
    cursor: "head",
    truncated: false,
    hasMore: false,
    nextPollMs: 30_000,
  });
  const query = new URL(requests[0].url, "http://x").searchParams;
  assert.equal(new URL(requests[0].url, "http://x").pathname, "/v1/events");
  assert.equal(query.get("types"), "autopilot.run.finished");
  assert.equal(query.get("cursor"), null);
  assert.ok(Date.parse(query.get("since")) > Date.now());
});

test("events/poll with a cursor returns the logged events as occurrences", async () => {
  reply = () => [200, { events: [loggedEvent], nextCursor: "next", hasMore: true }];
  const { message } = await post("events/poll", {
    name: "autopilot.run.finished",
    cursor: "prev",
    maxEvents: 500,
    maxAgeMs: 60_000,
  });
  assert.deepEqual(message.result, {
    resultType: "complete",
    events: [
      {
        eventId: "whev_1",
        name: "autopilot.run.finished",
        timestamp: "2026-12-19T20:00:00.000Z",
        data: loggedEvent.data,
      },
    ],
    cursor: "next",
    truncated: false,
    hasMore: true,
    nextPollMs: 30_000,
  });
  const query = new URL(requests[0].url, "http://x").searchParams;
  assert.equal(query.get("cursor"), "prev");
  assert.equal(query.get("limit"), "100");
  const since = Date.parse(query.get("since"));
  assert.ok(since <= Date.now() - 59_000 && since > Date.now() - 70_000);
});

test("events/poll reads a maxAgeMs older than the epoch as the whole log", async () => {
  reply = () => [200, { events: [], nextCursor: "next", hasMore: false }];
  const { message } = await post("events/poll", {
    name: "post.created",
    cursor: "prev",
    maxAgeMs: Number.MAX_SAFE_INTEGER,
  });
  assert.equal(message.result.cursor, "next");
  const query = new URL(requests[0].url, "http://x").searchParams;
  assert.equal(query.get("since"), "1970-01-01T00:00:00.000Z");
});

test("events/poll answers an unreadable cursor from now, marked truncated", async () => {
  reply = (req) =>
    req.url.includes("cursor=")
      ? [400, { error: "Invalid cursor" }]
      : [200, { events: [], nextCursor: "head", hasMore: false }];
  const { message } = await post("events/poll", { name: "post.created", cursor: "garbage" });
  assert.equal(message.result.truncated, true);
  assert.equal(message.result.cursor, "head");
  assert.deepEqual(message.result.events, []);
  assert.equal(requests.length, 2);
});

test("events/poll refuses unknown events and arguments before calling the API", async () => {
  const unknown = await post("events/poll", { name: "made.up", cursor: null });
  assert.equal(unknown.message.error.code, -32023);
  assert.deepEqual(unknown.message.error.data, { kind: "event" });
  const args = await post("events/poll", { name: "post.created", arguments: { a: 1 } });
  assert.equal(args.message.error.code, -32602);
  const max = await post("events/poll", { name: "post.created", maxEvents: 0 });
  assert.equal(max.message.error.code, -32602);
  for (const cursor of ["", 42, { at: 1 }]) {
    const bad = await post("events/poll", { name: "post.created", cursor });
    assert.equal(bad.message.error.code, -32602);
  }
  const huge = await post("events/poll", { name: "post.created", cursor: "c1", maxAgeMs: 1e300 });
  assert.equal(huge.message.error.code, -32602);
  const missing = await post(
    "events/poll",
    { name: "post.created" },
    { "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "events/poll" },
  );
  assert.equal(missing.message.error.code, -32020);
  assert.equal(requests.length, 0);
});

test("events/poll maps a missing events.read scope to Forbidden", async () => {
  reply = () => [403, { error: "Insufficient permissions" }];
  const { message } = await post("events/poll", { name: "post.created", cursor: "x" });
  assert.equal(message.error.code, -32024);
});

test("API errors map to the extension's JSON-RPC codes", async () => {
  const cases = [
    [
      422,
      { error: "x", code: "callback_endpoint_error", reason: "challenge_failed" },
      -32027,
      { reason: "challenge_failed" },
    ],
    [404, { error: "x", code: "not_found", reason: "subscription" }, -32023, { kind: "subscription" }],
    [409, { error: "x", code: "resource_exhausted", reason: "subscriptions" }, -32025, { limit: "subscriptions" }],
    [400, { error: "x", code: "unsupported", reason: "deliveryMode" }, -32026, { feature: "deliveryMode" }],
    [400, { error: "x", code: "invalid_params" }, -32602, undefined],
    [403, { error: "Forbidden" }, -32024, undefined],
    [429, { error: "Rate limit exceeded" }, -32025, { limit: "rate" }],
  ];
  for (const [status, body, code, data] of cases) {
    reply = () => [status, body];
    const { message } = await post("events/subscribe", subscribeParams);
    assert.equal(message.error.code, code, JSON.stringify(body));
    assert.deepEqual(message.error.data, data);
  }
});

test("an unusable workspace selection maps to Forbidden, not an internal error", async () => {
  reply = () => [403, { error: "Workspace access revoked" }];
  const { message } = await post("events/subscribe", subscribeParams, { "X-Notra-Organization-Id": "org_gone" });
  assert.equal(message.error.code, -32024);
  assert.match(message.error.message, /workspace/i);
});

test("routing headers must match, and Mcp-Name is required from 2026-07-28", async () => {
  const mismatch = await post("events/subscribe", subscribeParams, { "Mcp-Name": "geo.alert.triggered" });
  assert.equal(mismatch.status, 400);
  assert.equal(mismatch.message.error.code, -32020);
  const method = await post("events/subscribe", subscribeParams, {
    "Mcp-Name": "autopilot.run.finished",
    "Mcp-Method": "events/unsubscribe",
  });
  assert.equal(method.message.error.code, -32020);
  const missing = await post("events/unsubscribe", subscribeParams, { "MCP-Protocol-Version": "2026-07-28" });
  assert.equal(missing.message.error.code, -32020);
  const encoded = await post("events/subscribe", subscribeParams, {
    "Mcp-Name": `=?base64?${Buffer.from("autopilot.run.finished").toString("base64")}?=`,
  });
  assert.equal(encoded.message.result.id, subscription.id);
  const listed = await post("events/list", undefined, {
    "MCP-Protocol-Version": "2026-07-28",
    "Mcp-Method": "events/list",
  });
  assert.ok(listed.message.result);
  const noMethod = await post("events/list", undefined, { "MCP-Protocol-Version": "2026-07-28" });
  assert.equal(noMethod.message.error.code, -32020);
  assert.equal(requests.length, 2);
});

test("notifications and malformed envelopes subscribe nothing", async () => {
  const notification = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ jsonrpc: "2.0", method: "events/subscribe", params: subscribeParams }),
  });
  assert.equal(notification.status, 202);
  const malformed = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer test-account-key",
      Accept: "application/json, text/event-stream",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ id: 9, method: "events/subscribe", params: subscribeParams }),
  });
  assert.equal(malformed.status, 400);
  assert.equal((await malformed.json()).error.code, -32600);
  assert.equal(requests.length, 0);
});

test("events/* without a token gets the OAuth challenge", async () => {
  const response = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json, text/event-stream", "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "events/list" }),
  });
  assert.equal(response.status, 401);
  assert.match(response.headers.get("www-authenticate") ?? "", /resource_metadata/);
  assert.equal(requests.length, 0);
});

test("stdio serves 2026-07-28 clients that skip initialize and name the version in _meta", async () => {
  const { spawn } = await import("node:child_process");
  const { createInterface } = await import("node:readline");
  const child = spawn(process.execPath, ["build/index.js"], {
    env: {
      PATH: process.env.PATH,
      DOTENV_CONFIG_PATH: "/dev/null",
      NOTRA_API_KEY: "test-account-key",
      NOTRA_API_BASE: process.env.NOTRA_API_BASE,
      MCP_USE_ANONYMIZED_TELEMETRY: "false",
    },
    stdio: ["pipe", "pipe", "ignore"],
  });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const meta = {
    "io.modelcontextprotocol/protocolVersion": "2026-07-28",
    "io.modelcontextprotocol/clientCapabilities": {},
  };
  const call = async (id, method, params) => {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params: { ...params, _meta: meta } })}\n`);
    return JSON.parse((await lines.next()).value);
  };
  try {
    const discover = await call(1, "server/discover", {});
    assert.deepEqual(discover.result.capabilities.extensions["io.modelcontextprotocol/events"], {});
    const subscribed = await call(2, "events/subscribe", subscribeParams);
    assert.equal(subscribed.result.id, subscription.id);
    assert.equal(requests.at(-1).url, "/v1/events/subscriptions");
    reply = () => [200, { events: [], nextCursor: "head", hasMore: false }];
    const polled = await call(3, "events/poll", { name: "autopilot.run.finished", cursor: null });
    assert.equal(polled.result.cursor, "head");
  } finally {
    child.kill();
  }
});
