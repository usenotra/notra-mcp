import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createTaskSessionFromClient, resultFromTaskOutcome } from "@modelcontextprotocol/ext-tasks/client";
import { TOOLSET_VALUES } from "../build/constants/toolset.js";

const modern = "2026-07-28";
const legacy = ["2025-11-25", "2025-06-18"];
const clientInfo = { name: "protocol-test", version: "1" };
const workspace = { id: "ws_demo", name: "Demo", slug: "demo", logo: null, category: null };
const extension = "io.modelcontextprotocol/tasks";
const capabilities = { extensions: { [extension]: {} } };
const brandId = "brand_job_" + "a".repeat(32);
const postId = "job_" + "b".repeat(32);
const rescanId = "18e2b918-14f8-4605-a7f4-9d1667a3f53d";
const fullScanId = "17e2b918-14f8-4605-a7f4-9d1667a3f53d";
const scanPath = "/v1/projects/demo/geo/scans";
let status = "queued";
let writes = 0;
let reads = 0;
let lastScope;
const api = createServer((req, res) => {
  if (req.url.startsWith(scanPath)) {
    const scanId = req.url.includes("/prompts/") || req.url.endsWith(rescanId) ? rescanId : fullScanId;
    const createdAt = "2026-12-28T09:00:00.000Z";
    const scan = {
      id: scanId,
      projectId: "demo",
      status,
      createdAt,
      startedAt: createdAt,
      finishedAt: status === "running" ? null : "2026-12-28T09:01:00.000Z",
      errorMessage: status === "failed" ? "Scan failed" : null,
      summary: { completedChecks: 2, plannedChecks: 3, mentionCount: 1, failedChecks: 0, engines: [] },
    };
    const statusUrl = scanPath + "/" + scanId;
    if (req.method === "POST") writes++;
    else assert.equal(req.url, statusUrl);
    res
      .writeHead(req.method === "POST" ? 202 : 200, { "Content-Type": "application/json" })
      .end(JSON.stringify({ organization: workspace, ...(req.method === "POST" ? { scanId, statusUrl } : { scan }) }));
    return;
  }
  if (req.url.includes("/generate")) {
    const brand = req.url.includes("brand-identities");
    lastScope = req.headers["x-notra-organization-id"];
    if (req.method === "POST") writes++;
    else {
      reads++;
      const denied =
        lastScope === "revoked"
          ? "Workspace access revoked"
          : lastScope === "mismatch"
            ? "This API key belongs to a different workspace than X-Notra-Organization-Id names"
            : undefined;
      if (denied) {
        res.writeHead(403, { "Content-Type": "application/json" }).end(JSON.stringify({ error: denied }));
        return;
      }
      const code =
        lastScope === "other" || !req.url.endsWith(brand ? brandId : postId)
          ? 404
          : req.headers.authorization === "Bearer limited"
            ? 403
            : lastScope === "offline"
              ? 503
              : 200;
      if (code !== 200) {
        res.writeHead(code, { "Content-Type": "application/json" }).end(JSON.stringify({ error: "Read failed" }));
        return;
      }
    }
    const job = {
      id: brand ? brandId : postId,
      organizationId: workspace.id,
      createdAt: "2026-12-28T09:00:00.000Z",
      updatedAt: "2026-12-28T09:01:00.000Z",
      completedAt: null,
      status,
      workflowRunId: "run",
      error: null,
      ...(brand
        ? { brandIdentityId: "brand", step: status === "running" ? "scraping" : null, currentStep: 1, totalSteps: 3 }
        : {
            contentType: "changelog",
            lookbackWindow: "last_7_days",
            repositoryIds: [],
            brandVoiceId: null,
            postId: status === "completed" ? "post" : null,
            source: "api",
          }),
    };
    res
      .writeHead(req.method === "POST" ? 202 : 200, { "Content-Type": "application/json" })
      .end(JSON.stringify(brand || req.method === "POST" ? { job, organization: workspace } : { job, events: [] }));
    return;
  }
  assert.equal(req.url, "/v1/me/workspaces");
  res.writeHead(200, { "Content-Type": "application/json" }).end(
    JSON.stringify({
      currentWorkspace: workspace,
      workspaces: [{ ...workspace, status: "active", isCurrent: true, role: "admin" }],
      authentication: { type: "apiKey" },
    }),
  );
});

before(async () => {
  api.listen(0, "127.0.0.1");
  await once(api, "listening");
});
after(() => api.close());

function start(t, entry, env = {}) {
  const child = spawn(process.execPath, [`build/${entry}.js`], {
    env: {
      ...process.env,
      PORT: "0",
      NOTRA_MCP_HOST: "127.0.0.1",
      NOTRA_MCP_RESOURCE: "https://mcp.usenotra.com/mcp",
      WORKOS_AUTHKIT_DOMAIN: "127.0.0.1:1",
      NOTRA_GEO_TOKEN: "",
      NOTRA_API_KEY: "synthetic",
      NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
      NOTRA_MCP_TOOLSETS: TOOLSET_VALUES.join(","),
      NOTRA_MCP_ENABLE_OUTREACH: "true",
      ...env,
    },
  });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout });
  return { child, lines };
}

function stdio(t) {
  const { child, lines } = start(t, "index");
  const output = lines[Symbol.asyncIterator]();
  return async (message) => {
    child.stdin.write(JSON.stringify(message) + "\n");
    if (message.id === undefined) return;
    const replies = [];
    do {
      const { value, done } = await output.next();
      assert.ok(!done, "unexpected stdio EOF");
      replies.push(JSON.parse(value));
    } while (replies.at(-1).method === "notifications/message");
    return replies;
  };
}

async function http(t, env) {
  const { lines } = start(t, "http", env);
  for await (const line of lines) {
    const match = line.match(/listening on port (\d+)/);
    if (match) return `http://127.0.0.1:${match[1]}/mcp`;
  }
  assert.fail("HTTP server exited before listening");
}

function post(url) {
  return async (message, version, headers) => {
    const { method, params } = message;
    const name = params?.name ?? params?.uri ?? params?.taskId;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(method !== "initialize" && { "MCP-Protocol-Version": version }),
        ...(version >= modern && { "Mcp-Method": method, ...(name && { "Mcp-Name": name }) }),
        ...headers,
      },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10000),
    });
    assert.equal(response.headers.has("Mcp-Session-Id"), false);
    if (message.id === undefined) {
      assert.equal(response.status, 202);
      return;
    }
    if (!response.headers.get("content-type")?.includes("text/event-stream")) return [await response.json()];
    const replies = [];
    const stream = Readable.fromWeb(response.body);
    try {
      for await (const line of createInterface({ input: stream })) {
        if (!line.startsWith("data:") || !line.slice(5).trim()) continue;
        const reply = JSON.parse(line.slice(5));
        replies.push(reply);
        if (reply.id !== undefined || reply.method === "notifications/subscriptions/acknowledged") break;
      }
    } finally {
      stream.destroy();
    }
    return replies;
  };
}

function client(send) {
  let id = 0;
  return async (method, params = {}, { version = modern, headers, error, logLevel, tasks, handle } = {}) => {
    if (version >= modern) {
      params = {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": version,
          "io.modelcontextprotocol/clientInfo": clientInfo,
          "io.modelcontextprotocol/clientCapabilities": tasks ? capabilities : {},
          "io.modelcontextprotocol/logLevel": logLevel,
        },
      };
    }
    const message = { jsonrpc: "2.0", id: ++id, method, params };
    const replies = await send(message, version, headers);
    const reply = replies.pop();
    if (method === "subscriptions/listen") {
      assert.equal(reply.method, "notifications/subscriptions/acknowledged");
      assert.equal(reply.params._meta["io.modelcontextprotocol/subscriptionId"], message.id);
      return;
    }
    assert.equal(reply.id, message.id, method);
    assert.equal(reply.error?.code, error, JSON.stringify(reply.error));
    assert.deepEqual(
      replies.map((r) => r.method),
      logLevel === "debug" ? ["notifications/message"] : [],
    );
    if (logLevel === "debug") {
      assert.equal(replies[0].params.level, "debug");
      assert.deepEqual(replies[0].params.data, { tool: params.name });
    }
    if (error) return reply.error;
    const { result } = reply;
    if (version === modern) {
      assert.equal(result.resultType, handle ? "task" : "complete", method);
      const info = result._meta["io.modelcontextprotocol/serverInfo"];
      assert.equal(info.name, "notra");
      assert.ok(info.version);
    } else {
      assert.equal(result.resultType, undefined);
    }
    return result;
  };
}

const whoami = { name: "whoami", arguments: {} };
async function tools(rpc, version) {
  const { tools } = await rpc("tools/list", {}, { version });
  assert.ok(tools.some((tool) => tool.name === whoami.name));
  const result = await rpc("tools/call", whoami, { version });
  assert.ok(!result.isError, result.content[0].text);
  assert.deepEqual(result.structuredContent.workspace, workspace);
  return tools;
}

for (const transport of ["HTTP", "scoped HTTP", "stdio"]) {
  test(`${transport} supports direct requests and both legacy handshakes`, { timeout: 30000 }, async (t) => {
    const url = transport === "stdio" ? undefined : await http(t);
    const send = url ? post(url + (transport === "scoped HTTP" ? "/demo" : "")) : stdio(t);
    const rpc = client(send);
    if (url) {
      const card = await (await fetch(url + "/server-card")).json();
      assert.equal(card.remotes.length, 2);
      for (const remote of card.remotes) assert.deepEqual(remote.supportedProtocolVersions, [modern, ...legacy]);
    }
    const catalog = await tools(rpc, modern);
    const discovery = await rpc("server/discover");
    assert.ok(discovery.supportedVersions.includes(modern));
    assert.ok(discovery.capabilities.tools);
    const uri = "notra://geo/glossary";
    assert.equal((await rpc("resources/read", { uri })).contents[0].uri, uri);
    await rpc("tools/call", whoami, { logLevel: "debug" });
    await rpc("tools/call", whoami);
    await rpc("tools/call", whoami, { logLevel: "warning" });
    const unsupported = await rpc("tools/list", {}, { version: "2099-01-01", error: -32022 });
    assert.equal(unsupported.data.requested, "2099-01-01");
    assert.ok(unsupported.data.supported.includes(modern));
    await rpc("ping", {}, { error: -32601 });
    await rpc("logging/setLevel", { level: "info" }, { error: -32601 });
    if (url) {
      for (const headers of [{ "Mcp-Method": "tools/list" }, { "Mcp-Name": "list_posts" }]) {
        await rpc("tools/call", whoami, { headers, error: -32020 });
      }
    }
    for (const version of legacy) {
      const init = await rpc("initialize", { protocolVersion: version, capabilities: {}, clientInfo }, { version });
      assert.equal(init.protocolVersion, version);
      assert.equal(init.capabilities.extensions?.[extension], undefined);
      await send({ jsonrpc: "2.0", method: "notifications/initialized" }, version);
      await tools(rpc, version);
      await rpc("tools/call", whoami);
    }
    const names = catalog.map((tool) => tool.name);
    assert.deepEqual(
      (await rpc("tools/list")).tools.map((tool) => tool.name),
      names,
    );
    assert.equal(new Set(names).size, names.length);
    assert.ok(names.includes("setup_autopilot"));
    for (const tool of catalog) {
      assert.ok(tool.title?.trim(), tool.name);
      assert.equal(typeof tool.annotations?.readOnlyHint, "boolean", tool.name);
      assert.equal(tool.inputSchema?.type, "object", tool.name);
      assert.equal(tool.outputSchema?.type, "object", tool.name);
    }
    await rpc("subscriptions/listen", { notifications: { toolsListChanged: true } });
  });
}

test("local HTTP checks Host independently of Origin and allows local browser clients", async (t) => {
  const url = await http(t);
  // Node fetch supplies its own Host header. Use an HTTP request to check the listener's Host policy.
  const req = request(url, { headers: { Host: "untrusted.example" } });
  req.end();
  const [response] = await once(req, "response");
  response.resume();
  assert.equal(response.statusCode, 403);
  for (const endpoint of [url, url + "/demo"]) {
    const rpc = client(post(endpoint));
    for (const Origin of [new URL(url).origin, "http://localhost:6274", "http://[::1]:6274"]) {
      await rpc("server/discover", {}, { headers: { Origin } });
    }
    for (const method of ["POST", "GET", "DELETE", "OPTIONS"]) {
      const res = await fetch(endpoint, { method, headers: { Origin: "https://untrusted.example" } });
      assert.equal(res.status, 403, `${method} ${endpoint}`);
      await res.body?.cancel();
    }
  }
  const card = await fetch(url + "/server-card", { headers: { Origin: "https://directory.example" } });
  assert.equal(card.status, 200);
  assert.equal(card.headers.get("access-control-allow-origin"), "*");
  await card.body.cancel();
});

test("hosted HTTP accepts connector origins and clients without Origin before dispatch", async (t) => {
  process.env.NOTRA_API_BASE = `http://127.0.0.1:${api.address().port}`;
  process.env.NOTRA_MCP_RESOURCE = "https://custom.example/mcp";
  const { createServer } = await import("../build/server.js");
  const { protectMcpHttp } = await import("../build/utils/http-origin.js");
  const server = createServer();
  const handle = protectMcpHttp(server.fetch, new URL(process.env.NOTRA_MCP_RESOURCE), false);
  t.after(() => server.close());
  const url = process.env.NOTRA_MCP_RESOURCE;
  const discover = (endpoint, origin, host = "custom.example") =>
    handle(
      new Request(endpoint, {
        method: "POST",
        headers: {
          Host: host,
          ...(origin === undefined ? {} : { Origin: origin }),
          Authorization: "Bearer synthetic",
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "MCP-Protocol-Version": modern,
          "Mcp-Method": "server/discover",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "server/discover",
          params: {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": modern,
              "io.modelcontextprotocol/clientInfo": clientInfo,
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        }),
      }),
    );
  const warn = t.mock.method(console, "warn", () => {});
  // Platform hostnames reach the same deployment, and a rebound page still sends its Origin.
  assert.equal((await discover(url, undefined, "deployment.example")).status, 200);
  assert.equal((await discover(url, "https://rebound.example", "rebound.example")).status, 403);
  warn.mock.resetCalls();
  for (const origin of [
    undefined,
    "https://custom.example",
    "https://app.usenotra.com",
    "https://www.usenotra.com",
    "https://usenotra.com",
    "https://claude.ai",
    "https://www.claude.ai",
    "https://claude.com",
    "https://www.claude.com",
    "https://app.claude.com",
    "https://chatgpt.com",
    "https://chat.openai.com",
    "https://cursor.com",
    "https://www.cursor.com",
    "https://cursor.sh",
    "https://vscode.dev",
    "https://insiders.vscode.dev",
    "https://github.dev",
    "https://grok.com",
    "https://gemini.google.com",
    "https://www.perplexity.ai",
    "https://perplexity.ai",
    "https://chat.mistral.ai",
    "http://localhost:6274",
    "vscode-file://vscode-app",
    "chrome-extension://pghallcbnfabbgfijhbcldaapmgidnaa",
    "moz-extension://2c127fa4-62c7-7e4f-90e5-472b45eecfdc",
    "tauri://localhost",
  ]) {
    const res = await discover(url, origin);
    assert.equal(res.status, 200, origin);
    assert.ok((await res.json()).result.supportedVersions.includes(modern));
  }
  assert.equal(warn.mock.callCount(), 0);
  for (const [origin, logged] of [
    ["null", "null"],
    ["", "malformed"],
    ["https://untrusted.example", "https://untrusted.example"],
    ["http://claude.ai", "http://claude.ai"],
    ["https://evil.claude.com", "https://evil.claude.com"],
    ["http://localhost.example:6274", "http://localhost.example:6274"],
    ["HTTPS://untrusted.example", "https://untrusted.example"],
    ["vscode-file://vscode-app, https://untrusted.example", "malformed"],
    ["https://chatgpt.com:8443", "https://chatgpt.com:8443"],
    ["https://cursor.com.example", "https://cursor.com.example"],
    ["https://custom.example/", "https://custom.example"],
    ["https://claude.ai, https://chatgpt.com", "malformed"],
    ["https://user:secret@untrusted.example/path?token=secret", "https://untrusted.example"],
    [`https://${"a".repeat(500)}.example`, `https://${"a".repeat(192)}`],
  ]) {
    for (const endpoint of [url, url + "/demo"]) {
      warn.mock.resetCalls();
      const res = await discover(endpoint, origin);
      assert.equal(res.status, 403, origin);
      await res.body.cancel();
      assert.deepEqual(
        warn.mock.calls.map((call) => call.arguments),
        [["MCP request refused, origin not allowed:", logged]],
      );
    }
  }
});

test("an Unkey build without our Dockerfile listens on every interface", async (t) => {
  const url = await http(t, { NOTRA_MCP_HOST: undefined, UNKEY_GIT_COMMIT_SHA: "synthetic" });
  // Only loopback listeners check Host, so this shows the public listener was picked.
  const req = request(url.replace("/mcp", "/health"), { headers: { Host: "deployment.example" } });
  req.end();
  const [response] = await once(req, "response");
  response.resume();
  assert.equal(response.statusCode, 200);
});

const generate = { name: "generate_post", arguments: { content_type: "changelog" } };
const generateBrand = { name: "generate_brand_identity", arguments: { website_url: "https://example.com" } };
const optedIn = { tasks: true };

for (const transport of ["HTTP", "scoped HTTP", "stdio"]) {
  test(transport + " resumes generation tasks without another write", { timeout: 30000 }, async (t) => {
    const rpc = client(
      transport === "stdio" ? stdio(t) : post((await http(t)) + (transport === "scoped HTTP" ? "/demo" : "")),
    );
    const discovery = await rpc("server/discover");
    assert.deepEqual(discovery.capabilities.extensions[extension], {});
    const before = writes;
    status = "queued";
    const task = await rpc("tools/call", generate, { tasks: true, handle: true });
    assert.equal(task.taskId, postId);
    assert.equal(task.status, "working");
    assert.equal(task.ttlMs, 604800000);
    assert.ok(task.pollIntervalMs > 0);
    assert.equal(task.createdAt, "2026-12-28T09:00:00.000Z");
    assert.equal(task.content, undefined);
    const params = { taskId: postId };
    status = "running";
    const working = await rpc("tasks/get", params, optedIn);
    assert.equal(lastScope, transport === "scoped HTTP" ? "demo" : undefined);
    assert.equal(working.status, "working");
    assert.equal(working.statusMessage, "running");
    assert.equal(working.result, undefined);
    await rpc("tasks/cancel", params, optedIn);
    await rpc("tasks/update", { ...params, inputResponses: {} }, optedIn);
    status = "completed";
    // A fresh process with the same API credentials can finish the request.
    const resumed = client(stdio(t));
    const done = await resumed("tasks/get", params, optedIn);
    assert.equal(done.status, "completed");
    assert.equal(done.result.structuredContent.job.postId, "post");
    assert.deepEqual(done.result.structuredContent.organization, workspace);
    assert.deepEqual(JSON.parse(done.result.content[0].text), done.result.structuredContent);
    assert.deepEqual((await rpc("tasks/get", params, optedIn)).result, done.result);
    assert.equal(writes, before + 1);
  });
}

test("brand progress and generation failures use tool result semantics", async (t) => {
  const rpc = client(post(await http(t)));
  status = "running";
  const task = await rpc("tools/call", generateBrand, { tasks: true, handle: true });
  assert.equal(task.taskId, brandId);
  assert.equal(task.ttlMs, 86400000);
  assert.equal(task.statusMessage, "scraping");
  status = "failed";
  const done = await rpc("tasks/get", { taskId: brandId }, optedIn);
  assert.equal(done.status, "completed");
  assert.equal(done.result.isError, true);
  assert.equal(done.result.structuredContent.job.status, "failed");
  status = "skipped";
  const skip = await rpc("tasks/get", { taskId: postId }, optedIn);
  assert.equal(skip.status, "completed");
  assert.equal(skip.result.structuredContent.job.status, "skipped");
});

test("legacy, non-declaring, failed and unreadable calls keep ordinary results", async (t) => {
  const rpc = client(post(await http(t)));
  status = "queued";
  const before = reads;
  for (const version of [modern, ...legacy]) {
    const result = await rpc("tools/call", generate, { version });
    assert.equal(result.structuredContent.job.id, postId);
  }
  await rpc("tools/call", whoami, optedIn);
  const bad = await rpc("tools/call", { name: "generate_post", arguments: {} }, optedIn);
  assert.equal(bad.isError, true);
  assert.equal(reads, before);
  const original = writes;
  const limited = await rpc("tools/call", generate, { tasks: true, headers: { Authorization: "Bearer limited" } });
  assert.equal(limited.structuredContent.job.id, postId);
  assert.equal(writes, original + 1);
});

test("task requests enforce capability, routing, toolsets and workspace authorization", async (t) => {
  const url = await http(t);
  const rpc = client(post(url));
  const params = { taskId: postId };
  const before = reads;
  const unauthorized = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "Mcp-Protocol-Version": modern,
      "Mcp-Method": "tasks/get",
      "Mcp-Name": postId,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tasks/get",
      params: {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": modern,
          "io.modelcontextprotocol/clientInfo": clientInfo,
          "io.modelcontextprotocol/clientCapabilities": capabilities,
        },
      },
    }),
  });
  assert.equal(unauthorized.status, 401);
  assert.ok(unauthorized.headers.has("www-authenticate"));
  await unauthorized.body?.cancel();
  for (const method of ["tasks/get", "tasks/cancel", "tasks/update"]) {
    const error = await rpc(method, { ...params, inputResponses: {} }, { error: -32021 });
    assert.deepEqual(error.data.requiredCapabilities, capabilities);
  }
  await rpc("tasks/get", params, { tasks: true, headers: { "Mcp-Name": "other" }, error: -32020 });
  await rpc("tasks/get", { taskId: "bad" }, { tasks: true, error: -32602 });
  await rpc("tasks/result", params, { tasks: true, error: -32601 });
  await rpc("tasks/list", {}, { tasks: true, error: -32601 });
  await client(post(url + "?toolsets=geo"))("tasks/get", params, { tasks: true, error: -32602 });
  assert.equal(reads, before);
  await rpc("tasks/get", { taskId: "job_" + "c".repeat(32) }, { tasks: true, error: -32602 });
  await rpc("tasks/get", params, { tasks: true, headers: { "X-Notra-Organization-Id": "other" }, error: -32602 });
  await client(post(url + "/other"))("tasks/cancel", params, {
    tasks: true,
    headers: { "X-Notra-Organization-Id": "demo" },
    error: -32602,
  });
  await rpc("tasks/get", params, { tasks: true, headers: { Authorization: "Bearer limited" }, error: -32602 });
  await rpc("tasks/get", params, { tasks: true, headers: { "X-Notra-Organization-Id": "offline" }, error: -32603 });
});

test("a task lookup that can never succeed is not reported as retryable", async (t) => {
  const rpc = client(post(await http(t)));
  for (const organization of ["revoked", "mismatch"]) {
    for (const method of ["tasks/get", "tasks/cancel"]) {
      const error = await rpc(
        method,
        { taskId: postId },
        { tasks: true, headers: { "X-Notra-Organization-Id": organization }, error: -32602 },
      );
      assert.doesNotMatch(error.message, /Retry/);
    }
  }
});

test("GEO scans and rescans return live progress and preserve the receipt on completion", async (t) => {
  const url = await http(t);
  const rpc = client(post(url + "?toolsets=geo"));
  const before = writes;
  for (const name of ["create_geo_scan", "rescan_geo_prompt"]) {
    status = "running";
    const prompt = name === "rescan_geo_prompt";
    const scanId = prompt ? rescanId : fullScanId;
    const task = await rpc(
      "tools/call",
      { name, arguments: { project_id: "demo", ...(prompt && { prompt_id: "p" }) } },
      { tasks: true, handle: true },
    );
    assert.equal(task.taskId, "scan.demo." + scanId);
    assert.equal(task.statusMessage, "2/3 checks, 1 mention");
    const params = { taskId: task.taskId };
    await client(post(url + "?toolsets=content"))("tasks/get", params, { tasks: true, error: -32602 });
    status = prompt ? "failed" : "completed";
    const done = await rpc("tasks/get", params, optedIn);
    assert.equal(done.status, "completed");
    assert.equal(Boolean(done.result.isError), prompt);
    assert.deepEqual(done.result.structuredContent, {
      organization: workspace,
      scanId,
      statusUrl: scanPath + "/" + scanId,
    });
    assert.equal(JSON.parse(done.result.content[0].text).scan.status, status);
  }
  assert.equal(writes, before + 2);
});

test("the official Tasks client can settle all four tool calls concurrently", { timeout: 30000 }, async (t) => {
  const url = await http(t);
  const sdk = new Client(clientInfo, { capabilities, versionNegotiation: { mode: "auto" } });
  t.after(() => sdk.close());
  await sdk.connect(
    new StreamableHTTPClientTransport(new URL(url), {
      requestInit: { headers: { Authorization: "Bearer synthetic" } },
    }),
  );
  assert.equal(sdk.getProtocolEra(), "modern");
  const send = post(url);
  let id = 0;
  const session = createTaskSessionFromClient(sdk, {
    endpointId: url,
    v2RequestFraming: { protocolVersion: modern, clientInfo, clientCapabilities: capabilities },
    // The Tasks adapter owns the modern wire format and delegates transport to the host.
    rawDispatch: async (request) => {
      const reply = (await send({ ...request, jsonrpc: "2.0", id: ++id }, modern)).at(-1);
      return reply.error ? { kind: "error", error: reply.error } : { kind: "result", result: reply.result };
    },
  });
  t.after(() => session.close());
  const before = writes;
  status = "running";
  const calls = [
    [generate, postId],
    [generateBrand, brandId],
    [{ name: "create_geo_scan", arguments: { project_id: "demo" } }, fullScanId],
    [{ name: "rescan_geo_prompt", arguments: { project_id: "demo", prompt_id: "p" } }, rescanId],
  ];
  const runs = await Promise.all(calls.map(([tool]) => session.callTool(tool.name, tool.arguments)));
  for (const run of runs) assert.equal(run.kind, "task");
  status = "completed";
  await Promise.all(
    runs.map(async (run, i) => {
      const { outcome } = await run.settle();
      const result = resultFromTaskOutcome(outcome);
      assert.equal(result.structuredContent.organization.id, workspace.id);
      assert.equal(result.structuredContent.job?.id ?? result.structuredContent.scanId, calls[i][1]);
    }),
  );
  assert.equal(writes, before + calls.length);
});
