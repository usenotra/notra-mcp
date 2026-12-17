import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { test } from "node:test";

process.env.NOTRA_API_BASE = "http://127.0.0.1:1";
delete process.env.NOTRA_MCP_TOOLSETS;
delete process.env.NOTRA_MCP_ENABLE_OUTREACH;
const { createServer } = await import("../build/server.js");
const server = createServer();
let id = 0;

async function rpc(method, params) {
  const response = await server.fetch(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: {
        Authorization: "Bearer test",
        Accept: "application/json, text/event-stream",
        "Content-Type": "application/json",
        "MCP-Protocol-Version": "2025-06-18",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }),
    }),
  );
  const text = await response.text();
  const line = text.split("\n").find((row) => row.startsWith("data:"));
  const { result, error } = JSON.parse(line ? line.slice(5) : text);
  assert.equal(error, undefined);
  return result;
}

const organization = { id: "org", slug: "example", name: "Example", logo: null, category: null };

test("every view in views/ is attached to a tool and served as a resource", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization }));
  const folders = (await readdir(new URL("../views", import.meta.url), { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !["components", "shared"].includes(entry.name))
    .map((entry) => entry.name)
    .sort();
  const { tools } = await rpc("tools/list", {});
  const uris = new Map(
    tools.flatMap((tool) => {
      const uri = tool._meta?.ui?.resourceUri;
      return uri
        ? [
            [
              uri
                .split("/")
                .pop()
                .replace(/\.html$/, ""),
              uri,
            ],
          ]
        : [];
    }),
  );
  assert.deepEqual([...uris.keys()].sort(), folders);
  for (const uri of uris.values()) {
    const { contents } = await rpc("resources/read", { uri });
    assert.match(contents[0].mimeType, /^text\/html/);
    assert.match(contents[0].text, /<script/);
  }
});

test("views show the dashboard tools they were built for", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ organization }));
  const { tools } = await rpc("tools/list", {});
  const views = Object.fromEntries(tools.map((tool) => [tool.name, tool._meta?.ui?.resourceUri]));
  for (const [tool, view] of [
    ["get_geo_snapshot", "geo-snapshot"],
    ["list_geo_whats_next", "geo-whats-next"],
    ["get_geo_search_console", "geo-search-console"],
    ["get_geo_content_citations", "geo-content-citations"],
    ["get_autopilot_brief", "autopilot-brief"],
    ["get_credits", "credits"],
  ]) {
    assert.match(views[tool] ?? "", new RegExp(`/${view}\\.html$`), tool);
  }
});
