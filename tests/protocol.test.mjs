import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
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

function start(t, entry) {
  const child = spawn(process.execPath, [`build/${entry}.js`], {
    env: {
      ...process.env,
      PORT: "0",
      WORKOS_AUTHKIT_DOMAIN: "127.0.0.1:1",
      NOTRA_GEO_TOKEN: "",
      NOTRA_API_KEY: "synthetic",
      NOTRA_API_BASE: `http://127.0.0.1:${api.address().port}`,
      NOTRA_MCP_TOOLSETS: TOOLSET_VALUES.join(","),
      NOTRA_MCP_ENABLE_OUTREACH: "true",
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

async function http(t) {
  const { lines } = start(t, "http");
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
