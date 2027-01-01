import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
const { createServer } = await import("../build/server.js");
const secret = "private@example.org https://example.org/secret 192.0.2.2 prompt-canary";
const apiId = "f0262b69-002f-46eb-a79f-33c373a4ceff";
const server = createServer({ logToolCalls: true, withoutSkills: true });
server.all("/mcp/:organization", (c) => {
  if (c.req.param("organization") === "failed") return c.json({ error: secret }, 502);
  if (c.req.param("organization") === "unexpected") throw new Error(secret);
  return server.fetch(new Request("http://localhost/mcp", c.req.raw));
});
server.use("mcp:tools/call", async (ctx, next) => {
  if (ctx.params.name === "list_workspaces") throw new Error(secret);
  return next();
});

function credits() {
  return Response.json(
    {
      organization: { id: "workspace-canary", name: secret, slug: "private", logo: null, category: null },
      credits: null,
    },
    { headers: { "X-Request-Id": apiId } },
  );
}

async function call(name, args = {}, path = "/mcp", modern = false, workspace = "workspace-canary") {
  const version = modern ? "2026-07-28" : "2025-06-18";
  const params = { name, arguments: args };
  if (modern) {
    params._meta = {
      "io.modelcontextprotocol/protocolVersion": version,
      "io.modelcontextprotocol/clientInfo": { name: secret, version: "1" },
      "io.modelcontextprotocol/clientCapabilities": {},
    };
  }
  const response = await server.fetch(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer token-canary",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": version,
        ...(modern && { "MCP-Method": "tools/call", "MCP-Name": name }),
        ...(workspace && { "X-Notra-Organization-Id": workspace }),
        "X-Request-Id": "user-canary",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: secret, method: "tools/call", params }),
    }),
  );
  const text = await response.text();
  await setImmediate();
  return { status: response.status, requestId: response.headers.get("x-request-id"), text };
}

function capture(t) {
  const logs = t.mock.method(console, "log", () => {});
  return (response) => {
    assert.equal(logs.mock.callCount(), 1);
    const [line] = logs.mock.calls[0].arguments;
    assert.doesNotMatch(line, /canary|private|@|example|192\.0\.2\.2|Bearer|[\r\n]/i);
    const log = JSON.parse(line);
    assert.equal(log.event, "mcp.tool.call");
    assert.equal(log.requestId, response.requestId);
    assert.match(log.requestId, /^[a-f0-9-]{36}$/);
    assert.equal(log.status, response.status);
    assert.equal(log.time, new Date(log.time).toISOString());
    assert.ok(log.durationMs >= 0);
    assert.ok(log.release);
    return log;
  };
}

test("one bounded line for a successful call, joining the generated and returned API IDs", async (t) => {
  const read = capture(t);
  const api = t.mock.method(globalThis, "fetch", credits);
  const response = await call("get_credits");
  assert.match(response.text, /workspace-canary/);
  const log = read(response);
  assert.deepEqual(Object.keys(log).sort(), [
    "apiRequestId",
    "apiStatus",
    "durationMs",
    "event",
    "outcome",
    "release",
    "requestId",
    "status",
    "time",
    "tool",
  ]);
  assert.equal(log.tool, "get_credits");
  assert.equal(log.outcome, "success");
  assert.equal(log.apiRequestId, apiId);
  assert.equal(log.apiStatus, 200);
  assert.equal(new Headers(api.mock.calls[0].arguments[1].headers).get("x-request-id"), log.requestId);
});

test("unknown arguments fail before dispatch without logging their names or values", async (t) => {
  const read = capture(t);
  const api = t.mock.method(globalThis, "fetch", credits);
  const response = await call("get_credits", { prompt: secret, private_canary: true });
  assert.match(response.text, /Unrecognized keys.*prompt.*private_canary/);
  assert.match(response.text, /"isError":true/);
  assert.equal(api.mock.callCount(), 0);
  const log = read(response);
  assert.equal(log.tool, "get_credits");
  assert.equal(log.outcome, "error");
  assert.equal(log.cause, "tool_error");
});

test("a schema rejection inside HTTP 200 is a tool error even before handler dispatch", async (t) => {
  const read = capture(t);
  const response = await call("get_post", { post_id: { secret } });
  assert.equal(response.status, 200);
  assert.match(response.text, /"isError":true/);
  const log = read(response);
  assert.equal(log.tool, "get_post");
  assert.equal(log.outcome, "error");
  assert.equal(log.cause, "tool_error");
});

test("unknown names, RPC IDs and raw errors never become log fields", async (t) => {
  const read = capture(t);
  const log = read(await call(secret));
  assert.equal(log.tool, "unknown");
  assert.equal(log.outcome, "error");
});

test("a legacy batch logs each call once, including failures before dispatch", async (t) => {
  const logs = t.mock.method(console, "log", () => {});
  const api = t.mock.method(globalThis, "fetch", credits);
  const batch = ["get_credits", "get_post", "get_credits", secret].map((name, id) => ({
    jsonrpc: "2.0",
    id,
    method: "tools/call",
    params: { name, arguments: {} },
  }));
  const response = await server.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer token-canary",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify(batch),
    }),
  );
  await response.text();
  await setImmediate();
  const rows = logs.mock.calls.map((entry) => JSON.parse(entry.arguments[0]));
  assert.deepEqual(rows.map((row) => `${row.tool}:${row.outcome}`).sort(), [
    "get_credits:success",
    "get_credits:success",
    "get_post:error",
    "unknown:error",
  ]);
  assert.equal(new Set(rows.map((row) => row.requestId)).size, 4);
  for (const call of api.mock.calls) {
    const id = new Headers(call.arguments[1].headers).get("x-request-id");
    assert.equal(rows.find((row) => row.requestId === id).tool, "get_credits");
  }
});

test("API error bodies and arbitrary request ID headers are not logged", async (t) => {
  const read = capture(t);
  t.mock.method(globalThis, "fetch", () =>
    Response.json({ message: secret }, { status: 502, headers: { "x-request-id": secret } }),
  );
  const response = await call("get_credits");
  assert.match(response.text, /private@example/);
  const log = read(response);
  assert.equal(log.status, 200);
  assert.equal(log.apiRequestId, undefined);
  assert.equal(log.apiStatus, 502);
  assert.equal(log.cause, "api_error");
});

test("a timed-out workspace hint preserves the rejecting API response", async (t) => {
  const read = capture(t);
  const api = t.mock.method(globalThis, "fetch", async (url) => {
    if (url.endsWith("/workspaces")) throw new DOMException(secret, "TimeoutError");
    return Response.json(
      { message: "Organization selection required" },
      { status: 400, headers: { "X-Request-Id": apiId } },
    );
  });
  const response = await call("get_credits", {}, "/mcp", false, "");
  assert.equal(api.mock.callCount(), 2);
  assert.match(response.text, /list_workspaces/);
  const log = read(response);
  assert.equal(log.cause, "api_error");
  assert.equal(log.apiStatus, 400);
  assert.equal(log.apiRequestId, apiId);
});

test("overlapping requests keep API failures and identifiers separate", async (t) => {
  const sink = t.mock.method(console, "log", () => {});
  const ids = new Set();
  t.mock.method(globalThis, "fetch", async (url, options) => {
    ids.add(new Headers(options.headers).get("x-request-id"));
    if (url.endsWith("/credits")) {
      await setImmediate();
      return credits();
    }
    return Response.json({ error: secret }, { status: 403 });
  });
  const [ok, denied] = await Promise.all([call("get_credits"), call("whoami")]);
  assert.equal(ids.size, 2);
  assert.deepEqual(ids, new Set([ok.requestId, denied.requestId]));
  const logs = sink.mock.calls.map((entry) => JSON.parse(entry.arguments[0]));
  assert.equal(logs.length, 2);
  assert.equal(logs.find((log) => log.requestId === ok.requestId).apiRequestId, apiId);
  assert.equal(logs.find((log) => log.requestId === denied.requestId).apiStatus, 403);
});

for (const stage of ["fetch", "body"]) {
  test(`timeout during ${stage} is classified before conversion to a tool error`, async (t) => {
    const read = capture(t);
    const timeout = () => {
      throw new DOMException(secret, "TimeoutError");
    };
    t.mock.method(globalThis, "fetch", stage === "fetch" ? timeout : () => Object.assign(credits(), { json: timeout }));
    const response = await call("get_credits");
    assert.match(response.text, /timed out/);
    assert.equal(read(response).cause, "timeout");
  });
}

test("unhandled handler errors are classified without a message or stack", async (t) => {
  const read = capture(t);
  assert.equal(read(await call("list_workspaces")).cause, "unhandled");
});

test("scoped paths log once even when forwarded to the modern MCP endpoint", async (t) => {
  const read = capture(t);
  t.mock.method(globalThis, "fetch", credits);
  const response = await call("get_credits", {}, "/mcp/workspace-canary", true);
  assert.match(response.text, /workspace-canary/);
  assert.equal(read(response).outcome, "success");
});

for (const [path, status, cause] of [
  ["failed", 502, "http_error"],
  ["unexpected", 500, "unhandled"],
]) {
  test(`HTTP ${status} before dispatch logs no customer details`, async (t) => {
    const read = capture(t);
    const errors = t.mock.method(console, "error", () => {});
    const response = await call("get_credits", {}, `/mcp/${path}`);
    assert.equal(response.status, status);
    assert.equal(read(response).cause, cause);
    assert.equal(errors.mock.callCount(), 0);
  });
}

test("a failing logger does not change the tool result", async (t) => {
  t.mock.method(globalThis, "fetch", credits);
  const sink = t.mock.method(console, "log", () => {
    throw new Error("unavailable");
  });
  assert.match((await call("get_credits")).text, /workspace-canary/);
  assert.equal(sink.mock.callCount(), 1);
});
