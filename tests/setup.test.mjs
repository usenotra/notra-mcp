import assert from "node:assert/strict";
import { test } from "node:test";
import { flushMcpEvents } from "@usenotra/geo/mcp";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
process.env.NOTRA_GEO_TOKEN = "test-only";
delete process.env.NOTRA_MCP_TOOLSETS;
const { createServer } = await import("../build/server.js");
const server = createServer({ trackUsage: true });
let id = 0;
async function rpc(method, params, search = "?toolsets=setup") {
  const response = await server.fetch(
    new Request(`http://localhost/mcp${search}`, {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    }),
  );
  const text = await response.text();
  const data = text.split("\n").find((line) => line.startsWith("data:"));
  return JSON.parse(data ? data.slice(5) : text);
}
const call = (name, args, search) => rpc("tools/call", { name, arguments: args }, search);

function mockApi(t, reply) {
  const calls = [];
  const telemetry = [];
  t.mock.method(globalThis, "fetch", async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname !== "127.0.0.1") {
      telemetry.push(init?.body);
      return Response.json({});
    }
    if (url.pathname === "/v1/me/workspaces") return Response.json({});
    const request = {
      method: init.method,
      path: `${url.pathname}${url.search}`,
      body: init.body && JSON.parse(init.body),
    };
    calls.push(request);
    return reply(request);
  });
  t.after(() => flushMcpEvents());
  return { calls, telemetry };
}

const subscription = { url: "https://hooks.example.com/events", events: ["geo.alert.triggered"] };
const endpoint = {
  ...subscription,
  id: "webhook",
  enabled: true,
  organizationId: "org",
  createdAt: "2026-12-26T12:00:00.000Z",
};

const definition = {
  name: "Weekly visibility",
  schedule: { frequency: "weekly", dayOfWeek: 1 },
  nodes: [
    { id: "start", type: "core.trigger", title: "Start" },
    { id: "compare", type: "autopilot.compare-visibility", title: "Compare", config: { days: 7 } },
  ],
  edges: [{ source: "start", target: "compare" }],
};

test("setup writes require an explicit opt-in and exact user confirmation", async (t) => {
  const { calls } = mockApi(t, () => Response.json({}));
  const { tools } = (await rpc("tools/list", {})).result;
  const create = tools.find(({ name }) => name === "create_webhook_endpoint");
  assert.equal(create.annotations.openWorldHint, true);
  assert.equal(create.annotations.destructiveHint, true);
  assert.equal(create.annotations.readOnlyHint, false);
  assert.equal(create.annotations.idempotentHint, false);
  assert.ok(tools.length <= 64);
  for (const search of ["", "?toolsets=admin,autopilot,content,geo,settings,core,coding"]) {
    const listed = (await rpc("tools/list", {}, search)).result.tools.map(({ name }) => name);
    for (const [name, args] of [
      ["create_webhook_endpoint", { ...subscription, confirm: true }],
      ["get_autopilot_workflow", { workflow_id: "wf" }],
      ["save_autopilot_workflow", { definition, confirm: true }],
    ]) {
      assert.ok(!listed.includes(name));
      const { result } = await call(name, args, search);
      assert.equal(result.isError, true);
      assert.match(result.content[0].text, /setup/);
    }
  }
  for (const args of [
    subscription,
    { ...subscription, confirm: false },
    { ...subscription, confirm: true, url: "http://example.com" },
    { ...subscription, confirm: true, events: [] },
  ]) {
    const { error, result } = await call("create_webhook_endpoint", args);
    assert.ok(error || result.isError);
  }
  assert.deepEqual(calls, []);
});

test("the signing secret reaches only the caller's creation metadata once, never text, listings, logs or analytics", async (t) => {
  const secret = `whsec_${crypto.randomUUID()}`;
  const { calls, telemetry } = mockApi(t, ({ method }) =>
    method === "POST"
      ? Response.json({ endpoint, secret, notice: "Alert required" }, { status: 201 })
      : Response.json({ endpoints: [endpoint] }),
  );
  const logs = [];
  for (const name of ["debug", "error", "log", "info", "warn"])
    t.mock.method(console, name, (...args) => logs.push(args));
  const { result } = await call("create_webhook_endpoint", { ...subscription, confirm: true });
  assert.equal(result._meta?.["com.usenotra/signingSecret"] === secret, true);
  assert.equal(JSON.stringify(result).split(secret).length, 2);
  assert.deepEqual(result.structuredContent, { endpoint, notice: "Alert required" });
  const list = await call("list_webhook_endpoints", {});
  assert.equal(list.result.structuredContent.endpoints[0].id, endpoint.id);
  await flushMcpEvents();
  assert.ok(telemetry.some((body) => body?.includes("create_webhook_endpoint")));
  assert.equal(JSON.stringify([list, logs, telemetry]).includes(secret), false);
  assert.deepEqual(calls[0], { method: "POST", path: "/v1/webhooks", body: subscription });
});

test("API address, permission and quota refusals do not create a receipt or retry", async (t) => {
  const statuses = [400, 403, 429];
  const { calls } = mockApi(t, () => Response.json({ error: "Subscription refused" }, { status: statuses.shift() }));
  for (let i = 0; i < 3; i++) {
    const { result } = await call("create_webhook_endpoint", { ...subscription, confirm: true });
    assert.equal(result.isError, true);
    assert.equal(result._meta?.["com.usenotra/signingSecret"], undefined);
  }
  assert.equal(calls.length, 3);
});

test("create, read and replace an off workflow without sending any run or activation request", async (t) => {
  const saved = { workflowId: "wf", enabled: false, requiresDashboardApproval: true };
  const { calls } = mockApi(t, ({ method }) =>
    Response.json(method === "GET" ? { ...saved, definition } : { ...saved, created: method === "POST" }),
  );
  const write = { project_id: "project", definition, confirm: true };
  for (const args of [
    { ...write, enabled: true },
    { ...write, definition: { ...definition, enabled: true } },
    { ...write, confirm: false },
    { ...write, definition: { ...definition, schedule: { frequency: "weekly" } } },
  ]) {
    const { result, error } = await call("save_autopilot_workflow", args);
    assert.ok(error || result.isError);
  }
  assert.equal(calls.length, 0);
  const created = await call("save_autopilot_workflow", write);
  assert.deepEqual(created.result.structuredContent, { ...saved, created: true });
  const target = { project_id: "project", workflow_id: created.result.structuredContent.workflowId };
  const read = await call("get_autopilot_workflow", target);
  const revised = { ...read.result.structuredContent.definition, name: "Monday visibility" };
  const updated = await call("save_autopilot_workflow", { ...target, definition: revised, confirm: true });
  assert.deepEqual(updated.result.structuredContent, { ...saved, created: false });
  assert.deepEqual(calls, [
    { method: "POST", path: "/v1/autopilot/workflows?projectId=project", body: definition },
    { method: "GET", path: "/v1/autopilot/workflows/wf?projectId=project", body: undefined },
    { method: "PUT", path: "/v1/autopilot/workflows/wf?projectId=project", body: revised },
  ]);
});

test("large workflow definitions round-trip in order without mixing edits or exceeding the result cap", async (t) => {
  const nodes = Array.from({ length: 30 }, (_, i) => ({
    id: `n${i}`,
    type: i === 0 ? "core.trigger" : "autopilot.check-links",
    title: "查".repeat(160),
    description: "文".repeat(998) + "🌍",
  }));
  const large = {
    ...definition,
    nodes,
    edges: nodes.slice(1).map(({ id }, i) => ({ source: nodes[i].id, target: id })),
  };
  assert.ok(Buffer.byteLength(JSON.stringify(large)) > 96 * 1024);
  const saved = { workflowId: "wf", enabled: false, requiresDashboardApproval: true };
  const { calls } = mockApi(t, ({ method }) =>
    Response.json(method === "GET" ? { ...saved, definition: large } : { ...saved, created: false }),
  );
  const target = { project_id: "project", workflow_id: "wf" };
  const read = async (cursor) => (await call("get_autopilot_workflow", { ...target, cursor })).result;
  let page = await read();
  assert.ok(!page.isError);
  const firstCursor = page.structuredContent.definition.nextCursor;
  assert.ok(firstCursor);
  let json = "";
  for (;;) {
    assert.ok(Buffer.byteLength(JSON.stringify(page)) <= 96 * 1024);
    const { chunk, nextCursor } = page.structuredContent.definition;
    assert.ok(chunk.length && !/[\ud800-\udbff]$/.test(chunk));
    json += chunk;
    if (nextCursor === null) break;
    page = await read(nextCursor);
  }
  const edited = { ...JSON.parse(json), name: "Revised" };
  await call("save_autopilot_workflow", { ...target, confirm: true, definition: edited });
  assert.deepEqual(calls.at(-1), {
    method: "PUT",
    path: "/v1/autopilot/workflows/wf?projectId=project",
    body: { ...large, name: "Revised" },
  });
  large.name = "Concurrent change";
  const stale = await read(firstCursor);
  assert.equal(stale.isError, true);
  assert.match(stale.content[0].text, /restart/i);
});
