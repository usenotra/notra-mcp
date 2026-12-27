import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer, request } from "node:http";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { after, before, test } from "node:test";
import { TOOLSET_VALUES } from "../build/constants/toolset.js";

const modern = "2026-07-28";
const legacy = ["2025-11-25", "2025-06-18"];
const clientInfo = { name: "protocol-test", version: "1" };
const workspace = { id: "ws_demo", name: "Demo", slug: "demo", logo: null, category: null };
const api = createServer((req, res) => {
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
    const name = params?.name ?? params?.uri;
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
  return async (method, params = {}, { version = modern, headers, error, logLevel } = {}) => {
    if (version >= modern) {
      params = {
        ...params,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": version,
          "io.modelcontextprotocol/clientInfo": clientInfo,
          "io.modelcontextprotocol/clientCapabilities": {},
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
      assert.equal(result.resultType, "complete", method);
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

test("HTTP negotiates gzip for tool lists only and preserves the exact protocol response", async (t) => {
  const url = await http(t);
  async function send(suffix, encoding, headers = {}, method = "tools/list") {
    const req = request(url + suffix, {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": legacy[1],
        ...(encoding && { "Accept-Encoding": encoding }),
        ...headers,
      },
    });
    req.end(JSON.stringify({ jsonrpc: "2.0", id: "a-1", method, params: {} }));
    const [res] = await once(req, "response");
    const chunks = [];
    for await (const chunk of res) chunks.push(chunk);
    return { body: Buffer.concat(chunks), headers: res.headers, status: res.statusCode };
  }
  const { gunzipSync } = await import("node:zlib");
  for (const suffix of ["", "/demo?toolsets=geo&schemas=full"]) {
    const plain = await send(suffix);
    assert.equal(plain.status, 200);
    assert.match(plain.headers.vary, /Accept-Encoding/i);
    assert.equal(plain.headers["content-encoding"], undefined);
    assert.match(plain.body.toString(), /"tools":\[/);
    const encoded = await send(suffix, "br, GZip;q=0.9");
    assert.equal(encoded.headers["content-encoding"], "gzip");
    assert.equal(encoded.headers["content-type"], plain.headers["content-type"]);
    assert.ok(encoded.body.length < plain.body.length);
    assert.deepEqual(gunzipSync(encoded.body), plain.body);
  }
  for (const encoding of ["identity", "gzip;q=0, *", "gzip;q=bad", "gzip;q=0.5, identity"]) {
    assert.equal((await send("", encoding)).headers["content-encoding"], undefined);
  }
  assert.equal((await send("", "gzip", { "Cache-Control": "no-transform" })).headers["content-encoding"], undefined);
  assert.equal((await send("", "gzip", {}, "prompts/list")).headers["content-encoding"], undefined);
  assert.equal((await send("", "gzip", { Authorization: "" })).status, 401);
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
